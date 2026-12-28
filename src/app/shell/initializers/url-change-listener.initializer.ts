import type { Router } from '@angular/router'
import type { AppStateService } from '@onecx/angular-integration-interface'
import { CurrentLocationTopic, EventsTopic } from '@onecx/integration-interface'
import { filter } from 'rxjs'

import { constructCurrentUrl } from './history-location-sync.utils'

function followLocationChanges(router: Router, appStateService: AppStateService) {
  let lastUrl = ''
  let isFirstRoute = true
  appStateService.currentLocation$.subscribe(() => {
    const routerUrl = constructCurrentUrl()
    if (routerUrl === lastUrl) return
    lastUrl = routerUrl
    if (isFirstRoute) {
      isFirstRoute = false
      return
    }
    router.navigateByUrl(routerUrl, { replaceUrl: true, state: { isRouterSync: true } })
  })
}

function revertNavigationOnRequest() {
  const eventsTopic = new EventsTopic()
  eventsTopic.pipe(filter((event) => event.type === 'revertNavigation')).subscribe(() => {
    if (globalThis.history.length > 1) {
      globalThis.history.back()
    } else {
      console.log('No previous route in history.')
    }
  })
}

export function urlChangeListenerInitializer(
  router: Router,
  appStateService: AppStateService,
  currentLocationTopic: CurrentLocationTopic
) {
  return async () => {
    await appStateService.isAuthenticated$.isInitialized
    currentLocationTopic.publish({ url: constructCurrentUrl(), isFirst: true })
    followLocationChanges(router, appStateService)
    revertNavigationOnRequest()
  }
}
