import { readdirSync } from 'node:fs'

import { type AbstractOperation, Operation } from 'modify-source-webpack-plugin'
import type { Preloader } from 'src/app/shell/utils/preloader.utils'
import * as shell from 'src/app/shell/utils/preloader.utils'
import sourcePatchLoader from '../source-patch.loader'

import type { ModuleFederationPlugin } from './build-packages.fake'

type Config = Record<string, unknown>

interface BuildConfig extends Config {
  plugins: unknown[]
}

interface SharedConfig {
  singleton?: boolean
}

interface FederationConfig extends Config {
  shared: (library: string, config: SharedConfig) => SharedConfig | false
  additionalShared?: { libraryName: string; sharedConfig: SharedConfig }[]
}

interface SourcePatches {
  options?: { rules: { test: (module: { resource?: string }) => boolean; operations: AbstractOperation[] }[] }
}

/** The folder of every pre-loader, so that a new one is tested without a change here. */
export const preLoaders = readdirSync('pre_loaders', { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

/** What the shell expects of the pre-loader in this folder. */
export function expectedByShell(name: string): Preloader {
  const known = Object.values(shell).filter((value): value is Preloader => typeof value === 'object')
  const preLoader = known.find(({ windowKey }) => windowKey === name)
  if (!preLoader) throw new Error(`The shell does not load the pre-loader ${name}`)
  return preLoader
}

export const startPreLoader = (name: string) => import(`./${name}/src/main.ts`)

export async function moduleFederationOf(name: string): Promise<FederationConfig> {
  return (await import(`./${name}/module-federation.config.ts`)).default
}

/** The webpack config of a pre-loader. Nx always passes a `module.parser` to extend. */
export async function buildConfig(name: string, base: Config = {}): Promise<BuildConfig> {
  return (await import(`./${name}/webpack.config.ts`)).default({ module: { parser: {} }, ...base })
}

const isFederationPlugin = (plugin: unknown): plugin is ModuleFederationPlugin =>
  Object(plugin).constructor.name === 'ModuleFederationPlugin'

export const moduleFederationOptions = (config: BuildConfig): Config =>
  config.plugins.filter(isFederationPlugin)[0]._options

/** Applies a source patch the way the webpack loader of the plugin does. */
const applyOperation = (source: string, operation: AbstractOperation) =>
  Operation.apply(source, Operation.fromSerializable(Operation.makeSerializable(operation)))

interface LoaderRule {
  test?: RegExp
  loader?: string
}

function applySourcePatchLoader(config: BuildConfig, resource: string | undefined, source: string): string {
  const { rules = [] } = config['module'] as { rules?: LoaderRule[] }
  return rules
    .filter(({ test, loader }) => loader?.endsWith('source-patch.loader.js') && test?.test(resource ?? ''))
    .reduce((result) => runSourcePatchLoader(resource, result), source)
}

function runSourcePatchLoader(resourcePath: string | undefined, source: string): string {
  let patchedSource = source
  sourcePatchLoader.call({ resourcePath, callback: (_, result) => (patchedSource = result) }, source)
  return patchedSource
}

/** The source of a bundled file after the source patches of the build. */
export function patched(config: BuildConfig, resource: string | undefined, source: string): string {
  return config.plugins
    .flatMap((plugin) => (plugin as SourcePatches).options?.rules ?? [])
    .filter((rule) => rule.test({ resource }))
    .flatMap((rule) => rule.operations)
    .reduce(applyOperation, applySourcePatchLoader(config, resource, source))
}
