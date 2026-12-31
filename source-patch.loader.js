/**
 * Rspack loader that re-implements the two `ModifySourcePlugin` patches the
 * webpack build applied to third-party sources.
 *
 * It performs plain source-string (global) replacements and is only applied to
 * modules whose resource path matches the source-patch rules:
 *   - `@openng/optimus-ui` / `@openng/optimus-ui-utils` -> element creation + style-load patches
 *   - `@angular/platform-browser` -> Angular `SharedStylesHost` patch
 *
 * From Angular 19 on the style element is created by the free function `createStyleElement`, which does not know the
 * `SharedStylesHost`. There its uses are replaced by an arrow function which keeps the host as `this`.
 *
 * The replacement strings contain no `$` so they are safe to use verbatim with
 * `String#replace` (no special replacement-pattern handling required), matching
 * the `ReplaceOperation('all', search, replace)` semantics of the webpack plugin.
 */
// Creates the style element through the runtime hook. The shell creates styles before it has registered the hook.
const createHookedStyleElement = [
  '((style, doc) => {',
  ' const styleElement = doc.createElementFromSharedStylesHost',
  " ? doc.createElementFromSharedStylesHost({'this': this, 'arguments': [style]}, 'style')",
  " : doc.createElement('style');",
  ' styleElement.textContent = style;',
  ' return styleElement',
  ' })'
].join('')

function patchSharedStylesHost(source) {
  const result = source
    // Angular 18
    .replace(
      /this\.doc\.createElement\('style'/g,
      "this.doc.createElementFromSharedStylesHost({'this': this, 'arguments': Array.from(arguments)},'style'"
    )
    // Angular 19 and newer: styles of new components, then styles of new hosts
    .replace(/this\.inline, createStyleElement\)/g, 'this.inline, ' + createHookedStyleElement + ')')
    .replace(/createStyleElement\(style, this\.doc\)/g, createHookedStyleElement + '(style, this.doc)')

  // Without the patch the styles of components leak into the whole page, so a changed Angular must fail the build
  const uses = result.replace(/function createStyleElement\b/g, '')
  const unpatched = result === source || /\bcreateStyleElement\b/.test(uses)
  if (unpatched && /class SharedStylesHost\b/.test(source)) {
    throw new Error('source-patch.loader: could not patch how Angular SharedStylesHost creates style elements')
  }
  return result
}

module.exports = function sourcePatchLoader(source, sourceMap) {
  const resourcePath = this.resourcePath || ''

  let result = source

  // Optimus UI patch: route `document.createElement(` through a runtime hook and
  // disable shared style-name guards so each scoped app can load its styles.
  if (/[/\\]node_modules[/\\]@openng[/\\]optimus-ui(-utils)?[/\\]/.test(resourcePath)) {
    result = result.replace(
      /document\.createElement\(/g,
      'document.createOnecxElement({"this": this, "arguments": Array.from(arguments)},'
    )
    result = result.replace(/\b(Theme|Base)\.setLoadedStyleName\b/g, '(function(_){})')
  }

  // Angular `SharedStylesHost` patch: route the `<style>` element creation
  // through a runtime hook.
  if (/[/\\]node_modules[/\\]@angular[/\\]platform-browser[/\\]/.test(resourcePath)) {
    result = patchSharedStylesHost(result)
  }

  // The replacements keep every line, so the map of the previous loaders stays usable
  this.callback(null, result, sourceMap)
}
