import { inject, provideAppInitializer } from '@angular/core'
import { SLOT_SERVICE, SlotService } from '@onecx/angular-remote-components'

import { BASE_PATH } from '../../shared/generated'
import { ShellIconLoaderService } from '../services/icon-loader.service'
import { NavigationFocusService } from '../services/navigation-focus.service'
import { provideDataInitializers } from './data-initializers.providers'
import { provideRenderingInitializers } from './rendering-initializers.providers'

/** Services started while the shell boots; the order of the initializers is significant. */
export function provideShellStartup() {
  return [
    ...provideDataInitializers(),
    ...provideRenderingInitializers(),
    { provide: SLOT_SERVICE, useExisting: SlotService },
    { provide: BASE_PATH, useValue: './shell-bff' },
    provideAppInitializer(() => {
      inject(ShellIconLoaderService).init()
    }),
    provideAppInitializer(() => {
      inject(NavigationFocusService).init()
    })
  ]
}
