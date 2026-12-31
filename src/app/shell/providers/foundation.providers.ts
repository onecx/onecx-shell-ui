import { LIVE_ANNOUNCER_ELEMENT_TOKEN } from '@angular/cdk/a11y'
import { DOCUMENT } from '@angular/common'
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http'
import { APP_ID, provideZoneChangeDetection } from '@angular/core'

import { createShellLiveAnnouncerElement } from '../services/navigation-focus.service'
import { SHELL_APP_ID } from '../utils/styles/shared-styles-host-overwrites.utils'
import { StylesheetAssetUrlInterceptor } from '../utils/styles/stylesheet-asset-url.interceptor'

/**
 * Tells the shell's own styles apart from those of a microfrontend. Has to be listed directly in the providers of
 * the root module, where `bootstrapModule` looks for it.
 */
export const shellAppIdProvider = { provide: APP_ID, useValue: SHELL_APP_ID }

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
