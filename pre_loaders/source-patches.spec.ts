import { buildConfig, patched } from './build.harness'

const createStyle = "this.doc.createElement('style', options)"
const createAny = "document.createElement('div')"
const sharedStyles = '/node_modules/@angular/platform-browser/dom.mjs'

const libraries = [
  ...['angular-18', 'angular-19', 'angular-20', 'angular-21'].map((name) => ({
    name,
    library: '/node_modules/primeng/button.mjs',
    hook: 'document.createElementFromPrimeNg',
    guard: 'Theme.setLoadedStyleName'
  })),
  ...['optimus-ui', 'optimus-ui-utils'].map((library) => ({
    name: 'angular-22',
    library: `/node_modules/@openng/${library}/button.mjs`,
    hook: 'document.createOnecxElement',
    guard: 'Base.setLoadedStyleName'
  }))
]

describe.each(libraries)('source patches of $name for $library', ({ name, library, hook, guard }) => {
  it('given the UI library, when it creates an element, then the shell learns who creates it', async () => {
    const source = patched(await buildConfig(name), library, `${createAny};${createAny}`)

    const hooked = `${hook}({"this": this, "arguments": Array.from(arguments)},'div')`
    expect(source).toBe(`${hooked};${hooked}`)
  })

  it('given the UI library, when it marks a style as loaded, then the mark is ignored', async () => {
    const source = patched(await buildConfig(name), library, `${guard}('button');${guard}('menu')`)

    expect(source).toBe("(function(_){})('button');(function(_){})('menu')")
  })

  it('given Angular, when it creates a shared style, then the shell learns which host creates it', async () => {
    const source = patched(await buildConfig(name), sharedStyles, `${createStyle};${createStyle}`)

    const hooked =
      "this.doc.createElementFromSharedStylesHost({'this': this, 'arguments': Array.from(arguments)},'style', options)"
    expect(source).toBe(`${hooked};${hooked}`)
  })

  it('given code that belongs to another library, when built, then it stays as it is', async () => {
    const config = await buildConfig(name)
    const both = `${createAny};${createStyle}`

    expect(patched(config, '/node_modules/@angular/core/core.mjs', both)).toBe(both)
    expect(patched(config, undefined, both)).toBe(both)
    expect(patched(config, library, createStyle)).toBe(createStyle)
    expect(patched(config, sharedStyles, createAny)).toBe(createAny)
  })
})
