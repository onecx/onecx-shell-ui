import type { Router } from '@angular/router'
import { getNormalizedBrowserLocales, normalizeLocales } from '@onecx/accelerator'
import type { AppStateService, UserService } from '@onecx/angular-integration-interface'
import type { UserProfile } from '@onecx/integration-interface'
import { catchError, firstValueFrom, retry } from 'rxjs'

import type { UserProfileBffService } from '../../shared/generated'
import { initializationErrorHandler } from '../utils/initialization-error-handler.utils'

export interface UserProfileInitializerDependencies {
  userProfileBffService: UserProfileBffService
  userService: UserService
  appStateService: AppStateService
  router: Router
}

/**
 * Returns a copy, so that the response is left as received. Locales stay unset if the account has a locale, because
 * consumers fall back to it only then.
 */
function withNormalizedLocales(userProfile: UserProfile): UserProfile {
  const locales = userProfile.settings?.locales
  if (!locales && userProfile.accountSettings?.localeAndTimeSettings?.locale) return userProfile
  const normalized = locales ? normalizeLocales(locales) : getNormalizedBrowserLocales()
  return { ...userProfile, settings: { ...userProfile.settings, locales: normalized } }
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
  await userService.profile$.publish(withNormalizedLocales(response.userProfile))
}
