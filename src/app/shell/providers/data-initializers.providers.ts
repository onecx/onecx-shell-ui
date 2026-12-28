import { inject, provideAppInitializer } from '@angular/core'
import { Router } from '@angular/router'
import { AppStateService, ConfigurationService, UserService } from '@onecx/angular-integration-interface'

import { UserProfileBffService } from '../../shared/generated'
import { userProfileInitializer } from '../initializers/user-profile.initializer'
import { PermissionProxyService } from '../services/permission-proxy.service'

/** Permissions, configuration and user data loaded while the shell boots. */
export function provideDataInitializers() {
  return [
    provideAppInitializer(() => {
      inject(PermissionProxyService).init()
    }),
    provideAppInitializer(() => {
      inject(ConfigurationService).init()
    }),
    provideAppInitializer(() => {
      // Load dynamic content initializer lazily to avoid static import
      const [configService, routerEvents] = [inject(ConfigurationService), inject(Router).events]
      return import('../utils/styles/dynamic-content-initializer.utils').then(({ dynamicContentInitializer }) =>
        dynamicContentInitializer(configService, routerEvents)
      )
    }),
    provideAppInitializer(() =>
      userProfileInitializer({
        userProfileBffService: inject(UserProfileBffService),
        userService: inject(UserService),
        appStateService: inject(AppStateService),
        router: inject(Router)
      })
    )
  ]
}
