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
  {
    name: 'angular-22',
    library: '/node_modules/@openng/optimus-ui/button.mjs',
    hook: 'document.createOnecxElement',
    guard: 'Base.setLoadedStyleName'
  }
]

describe.each(libraries)('source patches of $name', ({ name, library, hook, guard }) => {
  it('given the UI library, when it creates an element, then the shell learns who creates it', async () => {
    const source = patched(await buildConfig(name), library, createAny)

    expect(source).toBe(`${hook}({"this": this, "arguments": Array.from(arguments)},'div')`)
  })

  it('given the UI library, when it marks a style as loaded, then the mark is ignored', async () => {
    const source = patched(await buildConfig(name), library, `${guard}('button')`)

    expect(source).toBe("(function(_){})('button')")
  })

  it('given Angular, when it creates a shared style, then the shell learns which host creates it', async () => {
    const source = patched(await buildConfig(name), sharedStyles, createStyle)

    expect(source).toBe(
      "this.doc.createElementFromSharedStylesHost({'this': this, 'arguments': Array.from(arguments)},'style', options)"
    )
  })

  it('given another source, when built, then it stays as it is', async () => {
    const config = await buildConfig(name)

    expect(patched(config, '/node_modules/@angular/core/core.mjs', createAny + createStyle)).toBe(
      createAny + createStyle
    )
    expect(patched(config, '', createAny + createStyle)).toBe(createAny + createStyle)
  })
})
