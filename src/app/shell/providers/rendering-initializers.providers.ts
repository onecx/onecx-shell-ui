import { HttpClient } from '@angular/common/http'
import { inject, provideAppInitializer } from '@angular/core'
import { AppStateService, ConfigurationService } from '@onecx/angular-integration-interface'
import { SLOT_SERVICE } from '@onecx/angular-remote-components'

import { shareMfContainer } from '../initializers/mf-container.initializer'
import { styleInitializer } from '../initializers/style.initializer'
import { ImageRepositoryService } from '../services/image-repository.service'

/** Slots, styles and images prepared while the shell boots. */
export function provideRenderingInitializers() {
  return [
    provideAppInitializer(() => {
      inject(SLOT_SERVICE).init()
    }),
    provideAppInitializer(() =>
      styleInitializer(inject(ConfigurationService), inject(HttpClient), inject(AppStateService))
    ),
    provideAppInitializer(() => {
      shareMfContainer()
    }),
    provideAppInitializer(() =>
      // Lazily initialize style changes listener
      import('../utils/styles/style-changes-listener.utils').then(({ styleChangesListenerInitializer }) =>
        styleChangesListenerInitializer()
      )
    ),
    provideAppInitializer(() => {
      inject(ImageRepositoryService).init()
    })
  ]
}
