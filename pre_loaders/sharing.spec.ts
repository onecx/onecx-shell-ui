import { moduleFederationOf } from './build.harness'

/** What the pre-loader shares, both what Nx finds itself and what the pre-loader adds. */
async function sharedAs(preLoader: string, library: string) {
  const { shared, additionalShared = [] } = await moduleFederationOf(preLoader)
  const added = additionalShared.find(({ libraryName }) => libraryName === library)
  return { found: shared(library, { singleton: true }), added: added?.sharedConfig }
}

it.each(['angular-18', 'angular-19'])(
  'given %s, when shared, then each microfrontend keeps its version',
  async (name) => {
    const { found } = await sharedAs(name, '@angular/core')

    expect(found).toMatchObject({ singleton: false, strictVersion: false })
  }
)

it('given angular-20, when shared, then Angular is added and each microfrontend keeps its version', async () => {
  const { found, added } = await sharedAs('angular-20', '@angular/core')

  expect(found).toMatchObject({ singleton: false })
  expect(added).toMatchObject({ singleton: false, requiredVersion: expect.stringContaining('20.') })
})

it.each([
  ['angular-21', '@angular/core', '21.'],
  ['angular-22', '@angular/core', '22.'],
  ['react-19', 'react', '19.'],
  ['react-19', '@onecx/react-utils', '8.']
])('given %s, when %s is shared, then there is a single instance', async (name, library, version) => {
  const { found, added } = await sharedAs(name, library)

  expect(found).toMatchObject({ singleton: true })
  expect(added).toMatchObject({ singleton: true, requiredVersion: expect.stringContaining(version) })
})

it.each(['angular-21', 'angular-22', 'react-19'])(
  'given %s, when rxjs is shared, then each microfrontend keeps its version',
  async (name) => {
    const { found, added } = await sharedAs(name, 'rxjs')

    expect(found).toMatchObject({ singleton: false })
    expect(added).toMatchObject({ singleton: false })
  }
)
