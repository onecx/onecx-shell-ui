import { NgModuleRef } from '@angular/core'
import { bootstrapModule } from '@onecx/angular-webcomponents'

vi.mock('@onecx/angular-webcomponents', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@onecx/angular-webcomponents')>()),
  bootstrapModule: vi.fn()
}))

it('given the shell, when bootstrapped, then patched libraries can create elements before the app starts', async () => {
  const factories: string[] = []
  vi.mocked(bootstrapModule).mockImplementation(async () => {
    factories.push(typeof (document as Document & { createOnecxElement?: unknown }).createOnecxElement)
    return {} as NgModuleRef<unknown>
  })

  await import('../bootstrap')

  expect(factories).toEqual(['function'])
})
