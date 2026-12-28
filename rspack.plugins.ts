import type { Compilation, Compiler } from '@rspack/core'

// Drops the JS output of entries that only contain stylesheets. Nx's
// `SuppressJsForCssOnlyEntryPlugin` reads `module.resourceResolveData`, which
// Rspack 1.x does not provide, so it never matches and the empty style-entry
// JS (which carries `import.meta` from the MF runtime) was still emitted and
// loaded as a classic script. Use Angular's explicit global-style entry names.
export class SuppressJsForCssOnlyEntryPlugin {
  constructor(private readonly styleEntries: Set<string>) {}

  apply(compiler: Compiler) {
    compiler.hooks.thisCompilation.tap('SuppressJsForCssOnlyEntryPlugin', (compilation: Compilation) => {
      compilation.hooks.processAssets.tap(
        {
          name: 'SuppressJsForCssOnlyEntryPlugin',
          stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_SUMMARIZE - 1
        },
        () => this.deleteStyleEntryJs(compilation)
      )
    })
  }

  private deleteStyleEntryJs(compilation: Compilation) {
    for (const chunk of compilation.chunks) {
      if (!this.styleEntries.has(chunk.name ?? '')) continue
      const cssFiles = [...chunk.files].filter((f) => f.endsWith('.css'))
      const jsFiles = [...chunk.files].filter((f) => f.endsWith('.js'))
      if (cssFiles.length === 0 || jsFiles.length !== 1) continue
      compilation.deleteAsset(jsFiles[0])
      chunk.files.delete(jsFiles[0])
    }
  }
}

/**
 * Maps runtime-fetched global-style bundle names to their emitted file names.
 * This keeps the requests independent of outputHashing: 'all' while preserving
 * hashed assets in production builds.
 */
export class EmitStyleManifestPlugin {
  constructor(private readonly styleEntries: readonly string[]) {}

  apply(compiler: Compiler) {
    compiler.hooks.thisCompilation.tap('EmitStyleManifestPlugin', (compilation: Compilation) => {
      compilation.hooks.processAssets.tap(
        {
          name: 'EmitStyleManifestPlugin',
          stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_OPTIMIZE
        },
        () => this.emitManifest(compiler, compilation)
      )
    })
  }

  private emitManifest(compiler: Compiler, compilation: Compilation) {
    const assetNames = Object.keys(compilation.assets)
    const manifest: Record<string, string> = {}

    for (const bundle of this.styleEntries) {
      const match = assetNames.find((name) => new RegExp(`^${bundle}(?:\\.[0-9a-f]+)?\\.css$`).test(name))
      if (match) {
        manifest[bundle] = match
      }
    }

    if (Object.keys(manifest).length > 0) {
      compilation.emitAsset('style-manifest.json', new compiler.webpack.sources.RawSource(JSON.stringify(manifest)))
    }
  }
}
