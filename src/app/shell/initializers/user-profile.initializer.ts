import type { Router } from '@angular/router'
import type { AppStateService, UserService } from '@onecx/angular-integration-interface'
import { catchError, firstValueFrom, retry } from 'rxjs'

import type { UserProfileBffService } from '../../shared/generated'
import { initializationErrorHandler } from '../utils/initialization-error-handler.utils'

export interface UserProfileInitializerDependencies {
  userProfileBffService: UserProfileBffService
  userService: UserService
  appStateService: AppStateService
  router: Router
}

export async function userProfileInitializer({
  userProfileBffService,
  userService,
  appStateService,
  router
}: UserProfileInitializerDependencies) {
  await appStateService.isAuthenticated$.isInitialized
  const response = await firstValueFrom(
    userProfileBffService.getUserProfile().pipe(
      retry({ delay: 500, count: 3 }),
      catchError((error) => initializationErrorHandler(error, router))
    )
  )
  if (!response) return

  console.log('ORGANIZATION : ', response.userProfile.organization)
  await userService.profile$.publish(response.userProfile)
}
