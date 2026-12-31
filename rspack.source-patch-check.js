/**
 * The source patch loader can change a file and a later loader can drop the change, so only the bundle tells whether
 * the shell really creates the styles of its Angular through the runtime hook.
 */
const PLUGIN_NAME = 'CheckSourcePatchPlugin'

const HOOKED_CALL = /createElementFromSharedStylesHost\(\{\s*["']?this\b/g

// Angular creates the styles of new components and those of new hosts
const PATCHED_SITES = 2

function countHookedSites(assets) {
  return (
    assets
      // the pre-loaders are copied into the bundle, their patches say nothing about the shell's own Angular
      .filter(({ name }) => name.endsWith('.js') && !name.includes('pre_loaders/'))
      .reduce((count, { source }) => count + (source.source().toString().match(HOOKED_CALL)?.length ?? 0), 0)
  )
}

class CheckSourcePatchPlugin {
  apply(compiler) {
    const { Compilation, WebpackError } = compiler.webpack
    compiler.hooks.thisCompilation.tap(PLUGIN_NAME, (compilation) => {
      // after the minifier, so that exactly the emitted code is checked
      const afterMinifying = { name: PLUGIN_NAME, stage: Compilation.PROCESS_ASSETS_STAGE_REPORT }
      compilation.hooks.processAssets.tap(afterMinifying, () => {
        const sites = countHookedSites(compilation.getAssets())
        if (sites >= PATCHED_SITES) return
        const message = `${PLUGIN_NAME}: the bundle calls createElementFromSharedStylesHost at ${sites} of ${PATCHED_SITES} places, so the source patch of Angular did not reach it`
        compilation.errors.push(new WebpackError(message))
      })
    })
  }
}

module.exports = { CheckSourcePatchPlugin }
