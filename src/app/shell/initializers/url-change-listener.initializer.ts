import type { Router } from '@angular/router'
import type { AppStateService } from '@onecx/angular-integration-interface'
import { CurrentLocationTopic, EventsTopic } from '@onecx/integration-interface'
import { distinctUntilChanged, filter, map, skip, startWith } from 'rxjs'

import { constructCurrentUrl } from './history-location-sync.utils'

function followLocationChanges(router: Router, appStateService: AppStateService) {
  const changedUrls$ = appStateService.currentLocation$.pipe(
    map(() => constructCurrentUrl()),
    startWith(''),
    distinctUntilChanged()
  )
  // the router already shows the first location, so skip the start value and that location
  changedUrls$.pipe(skip(2)).subscribe((routerUrl) => {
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
