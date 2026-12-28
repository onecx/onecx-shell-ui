import { LIVE_ANNOUNCER_ELEMENT_TOKEN } from '@angular/cdk/a11y'
import { DOCUMENT } from '@angular/common'
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http'
import { provideZoneChangeDetection } from '@angular/core'

import { createShellLiveAnnouncerElement } from '../services/navigation-focus.service'
import { StylesheetAssetUrlInterceptor } from '../utils/styles/stylesheet-asset-url.interceptor'

/** Change detection, accessibility and HTTP basics of the shell. */
export function provideShellFoundation() {
  return [
    provideZoneChangeDetection({ eventCoalescing: true }),
    // Stable shell live region so route-change title announcements survive MFE LiveAnnouncer instances
    // that would otherwise detach CDK's default .cdk-live-announcer-element (see the service module).
    {
      provide: LIVE_ANNOUNCER_ELEMENT_TOKEN,
      useFactory: (doc: Document) => createShellLiveAnnouncerElement(doc),
      deps: [DOCUMENT]
    },
    provideHttpClient(withInterceptorsFromDi()),
    { provide: HTTP_INTERCEPTORS, useClass: StylesheetAssetUrlInterceptor, multi: true }
  ]
}
