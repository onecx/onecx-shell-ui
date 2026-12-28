const sourcePatchLoader = require('./source-patch.loader')

const optimusSource = [
  "document.createElement('style');",
  "document.createElement('div');",
  "Theme.setLoadedStyleName('common');",
  "Theme.setLoadedStyleName('layer-order');",
  "Base.setLoadedStyleName('base');",
  "Base.setLoadedStyleName('button');"
].join('\n')

const patch = (resourcePath, source) => sourcePatchLoader.call({ resourcePath }, source)

describe('sourcePatchLoader for Optimus UI', () => {
  const patchedOptimusSource = [
    'document.createOnecxElement({"this": this, "arguments": Array.from(arguments)},\'style\');',
    'document.createOnecxElement({"this": this, "arguments": Array.from(arguments)},\'div\');',
    "(function(_){})('common');",
    "(function(_){})('layer-order');",
    "(function(_){})('base');",
    "(function(_){})('button');"
  ].join('\n')

  it.each([
    '/app/node_modules/@openng/optimus-ui/fesm2022/basecomponent.mjs',
    '/app/node_modules/@openng/optimus-ui-utils/dist/index.mjs',
    'C:\\app\\node_modules\\@openng\\optimus-ui\\fesm2022\\basecomponent.mjs',
    'C:\\app\\node_modules\\@openng\\optimus-ui-utils\\dist\\index.mjs'
  ])('given the resource %s, when loaded, then element creation and style guards are patched', (resourcePath) => {
    expect(patch(resourcePath, optimusSource)).toBe(patchedOptimusSource)
  })

  it('given only similar names, when loaded, then only exact style-setter references are replaced', () => {
    const source = 'OtherTheme.setLoadedStyleName(); ThemeXsetLoadedStyleName(); Base.setLoadedStyleNames();'

    expect(patch('/app/node_modules/@openng/optimus-ui/base.mjs', source)).toBe(source)
  })
})

describe('sourcePatchLoader for Angular platform-browser', () => {
  const angularPaths = [
    '/app/node_modules/@angular/platform-browser/fesm2022/browser.mjs',
    'C:\\app\\node_modules\\@angular\\platform-browser\\fesm2022\\browser.mjs'
  ]

  it.each(angularPaths)('given the resource %s, when loaded, then SharedStylesHost is patched', (resourcePath) => {
    const source = "this.doc.createElement('style'); this.doc.createElement('style');"
    const patched =
      "this.doc.createElementFromSharedStylesHost({'this': this, 'arguments': Array.from(arguments)},'style');"

    expect(patch(resourcePath, source)).toBe(`${patched} ${patched}`)
  })

  it.each(angularPaths)('given the resource %s, when loaded, then the Optimus patch is not applied', (resourcePath) => {
    expect(patch(resourcePath, optimusSource)).toBe(optimusSource)
  })
})

describe('sourcePatchLoader for unrelated resources', () => {
  it.each([
    '/app/src/example.js',
    '/app/node_modules/@openng/optimus-ui-themes/index.mjs',
    '/app/node_modules/@openng/optimus-ui-utils-extra/index.mjs',
    '/app/node_modules/@angular/platform-browser-extra/index.mjs',
    '/app/node_modules/primeng/index.mjs',
    undefined
  ])('given the resource %s, when loaded, then the source is unchanged', (resourcePath) => {
    const source = `${optimusSource}\nthis.doc.createElement('style');`

    expect(patch(resourcePath, source)).toBe(source)
  })
})
