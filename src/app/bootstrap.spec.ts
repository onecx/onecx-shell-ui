import { NgModuleRef } from '@angular/core'
import { Capability, ShellCapabilityService } from '@onecx/angular-integration-interface'
import { bootstrapModule } from '@onecx/angular-webcomponents'

import { AppModule } from './app.module'

vi.mock('@onecx/angular-webcomponents', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@onecx/angular-webcomponents')>()),
  bootstrapModule: vi.fn()
}))

it('given the shell, when bootstrapped, then the app starts after its capabilities are announced', async () => {
  const capabilities = new ShellCapabilityService()
  const announced: boolean[] = []
  vi.mocked(bootstrapModule).mockImplementation(async () => {
    announced.push(
      ...[
        Capability.PARAMETERS_TOPIC,
        Capability.CURRENT_LOCATION_TOPIC,
        Capability.ACTIVENESS_AWARE_MENUS,
        Capability.DOCUMENT_TITLE_TOPIC
      ].map((capability) => capabilities.hasCapability(capability))
    )
    return {} as NgModuleRef<unknown>
  })

  await import('../bootstrap')

  expect(bootstrapModule).toHaveBeenCalledExactlyOnceWith(AppModule, 'shell', false)
  expect(announced).toEqual([true, true, true, true])
})
