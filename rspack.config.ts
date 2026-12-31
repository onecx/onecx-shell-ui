import type { Configuration } from '@rspack/core'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { DefinePlugin } from '@rspack/core'
import { ModuleFederationPlugin } from '@module-federation/enhanced/rspack'
import { createConfig } from '@nx/angular-rspack'
import { normalizeProjectName } from '@nx/module-federation'
import { workspaceRoot } from '@nx/devkit'
import mfConfig from './module-federation.config'
import { buildAngularRspackOptions } from './rspack.angular-options'
import { EmitStyleManifestPlugin, SuppressJsForCssOnlyEntryPlugin } from './rspack.plugins'
import { resolveRuntimePlugins } from './rspack.runtime-plugins.js'
import { CheckSourcePatchPlugin } from './rspack.source-patch-check.js'
import { buildSharedMap } from './rspack.shared-map'

/**
 * Rspack build config for onecx-shell-ui.
 *
 * Replaces the previous `webpack.config.ts`, which used the deprecated
 * `@nx/angular/module-federation` `withModuleFederation` wrapper together with
 * two `ModifySourcePlugin` source patches, with the Nx Rspack migration path:
 *
 *   - the Angular base config comes from `@nx/angular-rspack`'s `createConfig`
 *     (the `convert-to-rspack` path);
 *   - Module Federation is applied **directly** with
 *     `@module-federation/enhanced/rspack`'s `ModuleFederationPlugin`,
 *     reconstructing `exposes` / `shared` / the container name by hand (mirroring
 *     `@nx/module-federation`'s Rspack `withModuleFederation` wrapper, whose
 *     deprecated `@nx/angular/module-federation` variant this replaces);
 *   - the two former `ModifySourcePlugin` patches (Optimus UI + Angular
 *     `SharedStylesHost`) are re-implemented as a source loader
 *     (`./source-patch.loader.js`).
 *
 * The inferred targets run the standard Rspack CLI. Build options live here;
 * Nx's task configuration selects production, development, or local-env.
 * `WEBPACK_SERVE` is cleared while creating Angular's config so the dev server
 * also gets ES module output.
 */

type SharedMapResult = Awaited<ReturnType<typeof buildSharedMap>>
type Environment = { production?: boolean; configuration?: string }

function resolveConfiguration(env: Environment): string {
  const configuration =
    env.configuration ??
    process.env['NX_TASK_TARGET_CONFIGURATION'] ??
    (env.production || process.env['NODE_ENV'] === 'production' ? 'production' : 'development')
  if (!['production', 'development', 'local-env'].includes(configuration)) {
    throw new Error(`Unknown Rspack configuration: ${configuration}`)
  }
  return configuration
}

/**
 * Initializes Angular's hash, which Nx's in-process compilation bypasses on
 * Angular 22, and returns the shutdown hook of its Sass worker pool.
 */
async function prepareAngularCompiler(): Promise<() => void> {
  // Resolve from the compiler so a second installed @angular/build is not initialized instead.
  const rspackRequire = createRequire(require.resolve('@nx/angular-rspack'))
  const compilerRequire = createRequire(rspackRequire.resolve('@nx/angular-rspack-compiler'))
  const angularBuildRoot = dirname(compilerRequire.resolve('@angular/build/package.json'))
  const { initializeHash }: { initializeHash: () => Promise<void> } = compilerRequire(
    join(angularBuildRoot, 'src/utils/hash.js')
  )
  const { shutdownSassWorkerPool }: { shutdownSassWorkerPool: () => void } = compilerRequire(
    join(angularBuildRoot, 'src/tools/esbuild/stylesheets/sass-language.js')
  )
  await initializeHash()
  return shutdownSassWorkerPool
}

// `@rspack/dev-server` sets `WEBPACK_SERVE` before this file loads, and while it
// is set `createConfig` emits classic (non-module) output, which cannot contain
// `import.meta` (used by @onecx/angular-utils). Clear it only for `createConfig`.
async function createAngularConfig(configuration: string): Promise<Configuration> {
  const angularOptions = buildAngularRspackOptions(configuration)
  const webpackServe = process.env.WEBPACK_SERVE
  delete process.env.WEBPACK_SERVE
  try {
    const [browserConfig] = await createConfig({ options: angularOptions })
    return browserConfig
  } finally {
    if (webpackServe !== undefined) {
      process.env.WEBPACK_SERVE = webpackServe
    }
  }
}

function findStyleEntries(entries: Configuration['entry']): Set<string> {
  return new Set(
    Object.entries(entries ?? {})
      .filter(([, entry]) => isStyleOnlyEntry(entry))
      .map(([name]) => name)
  )
}

function isStyleOnlyEntry(entry: unknown): boolean {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false
  const { import: inputs } = entry as { import?: string[] }
  return Array.isArray(inputs) && inputs.length > 0 && inputs.every((input) => input.endsWith('?ngGlobalStyles'))
}

function addBuildPlugins(browserConfig: Configuration, shutdownSassWorkerPool: () => void) {
  // Replace Nx's plugin (see SuppressJsForCssOnlyEntryPlugin).
  browserConfig.plugins = browserConfig.plugins.filter(
    (plugin) => plugin?.constructor?.name !== 'SuppressJsForCssOnlyEntryPlugin'
  )
  const styleEntries = findStyleEntries(browserConfig.entry)
  browserConfig.plugins.push(new SuppressJsForCssOnlyEntryPlugin(styleEntries))
  browserConfig.plugins.push(new EmitStyleManifestPlugin(['shell-styles', 'portal-layout-styles']))
  // Angular's application builder normally shuts down this shared pool.
  browserConfig.plugins.push({
    apply(compiler) {
      compiler.hooks.shutdown.tap('ShutdownAngularSassWorkerPool', shutdownSassWorkerPool)
    }
  })
}

function applyContainerSettings(browserConfig: Configuration) {
  browserConfig.output.uniqueName = mfConfig.name
  browserConfig.output.publicPath = 'auto'

  browserConfig.resolve ??= {}
  browserConfig.resolve.modules = [...(browserConfig.resolve.modules ?? ['node_modules']), workspaceRoot]

  // The container has `exposes`, so the standalone runtime chunk is disabled
  // (matches the original wrapper, which forced `runtimeChunk: false` for a
  // container with exposes).
  browserConfig.optimization = {
    ...(browserConfig.optimization ?? {}),
    runtimeChunk: false
  }
}

// Module Federation (direct, via @module-federation/enhanced/rspack).
// Mirrors `@nx/module-federation`'s Rspack `withModuleFederation` wrapper.
function addModuleFederation(browserConfig: Configuration, { shared, sharedLibraries }: SharedMapResult) {
  applyContainerSettings(browserConfig)

  const runtimePlugins = resolveRuntimePlugins(process.env, mfConfig)

  browserConfig.plugins.push(
    new ModuleFederationPlugin(
      {
        name: normalizeProjectName(mfConfig.name),
        filename: 'remoteEntry.js',
        library: { type: 'module' },
        dev: {
          disableHotTypesReload: true,
          disableDynamicRemoteTypeHints: true
        },
        exposes: mfConfig.exposes,
        remotes: {},
        shared,
        // The Angular 22 config passes `{ shareScope: 'angular_22' }` to
        // `withModuleFederation` (via `configOverride`).
        shareScope: 'angular_22',
        runtimePlugins
      },
      sharedLibraries.getReplacementPlugin()
    )
  )

  // The env var is only set from the module-federation-dev-server; attach the
  // runtime plugin (matches the original wrapper).
  browserConfig.plugins.push(new DefinePlugin({ 'process.env.NX_MF_DEV_REMOTES': process.env.NX_MF_DEV_REMOTES }))
}

function addSourcePatches(browserConfig: Configuration) {
  // Source patches (Optimus UI + Angular SharedStylesHost) as a source loader,
  // re-implementing the two former `ModifySourcePlugin` patches.
  const loader = require.resolve('./source-patch.loader.js')
  browserConfig.module.rules.push(
    { test: /[\/\\]node_modules[\/\\]@openng[\/\\]optimus-ui(-utils)?[\/\\]/, enforce: 'pre', loader },
    // After the Angular transform: it reads `@angular` files from disk again, which drops the changes of a `pre` loader.
    { test: /[\/\\]node_modules[\/\\]@angular[\/\\]platform-browser[\/\\]/, enforce: 'post', loader }
  )

  browserConfig.plugins.push(new CheckSourcePatchPlugin())

  // `createConfig` emits source maps via `SourceMapDevToolPlugin` (driven by the
  // `sourceMap` option), so no `devtool` is set here. Preserve the two
  // `webpack.config.ts` behaviours `createConfig` does not set.
  browserConfig.module.parser = {
    ...browserConfig.module.parser,
    javascript: {
      ...(browserConfig.module.parser?.javascript ?? {}),
      importMeta: false
    }
  }
}

/**
 * Standard Rspack CLI config entry point.
 */
export default async (env: Environment = {}) => {
  const configuration = resolveConfiguration(env)
  // Inference only needs output metadata; creating the full config here would
  // recursively request the project graph from buildSharedMap.
  if ((globalThis as typeof globalThis & { NX_GRAPH_CREATION?: boolean }).NX_GRAPH_CREATION) {
    return { output: { path: join(__dirname, 'dist/onecx-shell-ui') }, devServer: { port: 5000 } }
  }
  process.env['NG_BUILD_PARALLEL_TS'] ??= 'false'

  const shutdownSassWorkerPool = await prepareAngularCompiler()
  const browserConfig = await createAngularConfig(configuration)
  addBuildPlugins(browserConfig, shutdownSassWorkerPool)
  addModuleFederation(browserConfig, await buildSharedMap())
  addSourcePatches(browserConfig)

  return browserConfig
}
