import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import sourcePatchLoader from './source-patch.loader'

/** Runs the loader like the bundler does and hands out what it passes on. */
function runLoader(resourcePath, source, sourceMap) {
  const callback = vi.fn()
  sourcePatchLoader.call({ resourcePath, callback }, source, sourceMap)
  return callback.mock.calls[0]
}

const patch = (resourcePath, source) => runLoader(resourcePath, source)[1]

/**
 * Every installed Angular, the one of the shell and those of the pre-loaders, with the number of places which create
 * styles: Angular 19 and newer create those of new components and those of new hosts apart.
 */
const angularInstallations = [
  ['.', 2],
  ['pre_loaders/angular-18', 1],
  ...[19, 20, 21, 22].map((version) => [`pre_loaders/angular-${version}`, 2])
]

/** The patched file of `@angular/platform-browser` which holds the `SharedStylesHost`. */
function patchedSharedStylesHost(installation) {
  const folder = join(installation, 'node_modules/@angular/platform-browser/fesm2022')
  const file = readdirSync(folder)
    .filter((name) => name.endsWith('.mjs'))
    .map((name) => join(folder, name))
    .find((path) => readFileSync(path, 'utf8').includes('class SharedStylesHost'))
  return patch(join(process.cwd(), file), readFileSync(file, 'utf8'))
}

const optimusSource = [
  "document.createElement('style');",
  "document.createElement('div');",
  "Theme.setLoadedStyleName('common');",
  "Theme.setLoadedStyleName('layer-order');",
  "Base.setLoadedStyleName('base');",
  "Base.setLoadedStyleName('button');"
].join('\n')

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

describe('sourcePatchLoader for the installed Angular', () => {
  it.each(angularInstallations)('hooks every style creation of the Angular installed in %s', (installation, places) => {
    const patched = patchedSharedStylesHost(installation)

    expect(patched.match(/createElementFromSharedStylesHost\(\{/g)).toHaveLength(places)
    expect(patched).not.toMatch(/this\.doc\.createElement\('style'|this\.inline, createStyleElement/)
  })
})

const platformBrowser = '/app/node_modules/@angular/platform-browser/fesm2022/dom_renderer.mjs'

/** Runs the patched Angular 19+ code with a `SharedStylesHost` as `this`. */
function createStyles(host) {
  const source = [
    'class SharedStylesHost {',
    '  add(style) { return this.addUsage(style, this.inline, createStyleElement) }',
    '  addUsage(style, usages, creator) { return creator(style, this.doc) }',
    '  addHost(style) { return createStyleElement(style, this.doc) }',
    '}'
  ].join('\n')
  const Patched = new Function(`return ${patch(platformBrowser, source)}`)()
  const stylesHost = Object.assign(new Patched(), host)
  return [stylesHost.add('a {}'), stylesHost.addHost('b {}')]
}

describe('sourcePatchLoader for Angular 19 and newer', () => {
  it('given the runtime hook, when Angular 19+ creates styles, then the hook gets the host and the styles keep it', () => {
    const createElementFromSharedStylesHost = vi.fn(() => ({}))
    const host = { appId: 'app', doc: { createElementFromSharedStylesHost } }

    const styles = createStyles(host)

    expect(styles).toEqual([{ textContent: 'a {}' }, { textContent: 'b {}' }])
    expect(createElementFromSharedStylesHost).toHaveBeenNthCalledWith(
      1,
      { this: expect.objectContaining(host), arguments: ['a {}'] },
      'style'
    )
    expect(createElementFromSharedStylesHost).toHaveBeenCalledTimes(2)
  })

  it('given no runtime hook yet, when Angular 19+ creates styles, then they are created as usual', () => {
    const createElement = vi.fn(() => ({}))

    const styles = createStyles({ doc: { createElement } })

    expect(styles).toEqual([{ textContent: 'a {}' }, { textContent: 'b {}' }])
    expect(createElement).toHaveBeenCalledWith('style')
  })
})

describe('sourcePatchLoader for an Angular which changed again', () => {
  it.each([
    'class SharedStylesHost { add() { return this.doc.create("style") } }',
    'class SharedStylesHost { add(s) { createStyleElement(s, this.doc); createStyleElement(s, other) } }'
  ])('given an Angular which cannot be patched completely, then the build fails: %s', (source) => {
    expect(() => patch(platformBrowser, source)).toThrow('could not patch')
  })
})

describe('sourcePatchLoader source map', () => {
  it('given the map of a previous loader, when loaded, then it is passed on', () => {
    const sourceMap = { version: 3 }

    expect(runLoader(platformBrowser, 'a()', sourceMap)).toEqual([null, 'a()', sourceMap])
  })
})
