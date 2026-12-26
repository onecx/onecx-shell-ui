import { LiveAnnouncer } from '@angular/cdk/a11y'
import { TestBed } from '@angular/core/testing'
import { Event, NavigationEnd, Router } from '@angular/router'
import { Subject } from 'rxjs'

import { NavigationFocusService, TITLE_SETTLE_MS } from './navigation-focus.service'

const SHELL_MARKUP = `
  <nav><a id="menu-link" href="/b">Menu entry</a></nav>
  <div class="onecx-body-center" id="wrapper">
    <main class="onecx-body" id="ocx_main_content" tabindex="-1">
      <h1>Page</h1><button id="inside">Inside</button>
    </main>
  </div>
  <div role="dialog" aria-modal="true"><button id="dialog-button">OK</button></div>`

export const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

export const flushRender = () => jest.advanceTimersByTime(0)
export const flushTitle = () => jest.advanceTimersByTime(TITLE_SETTLE_MS)

export const interact = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))

export const setTitle = async (title: string) => {
  document.title = title
  // MutationObserver callbacks run as microtasks
  await Promise.resolve()
}

export const trackScrollTop = (element: HTMLElement, initial: number) => {
  let value = initial
  Object.defineProperty(element, 'scrollTop', {
    configurable: true,
    get: () => value,
    set: (next: number) => {
      value = next
    }
  })
}

function initService(events: Subject<Event>, announce: LiveAnnouncer['announce']) {
  TestBed.configureTestingModule({
    providers: [
      { provide: Router, useValue: { events } },
      { provide: LiveAnnouncer, useValue: { announce } }
    ]
  })
  const service = TestBed.inject(NavigationFocusService)
  service.init()
  return service
}

/** The service initialised against the shell markup, before the first navigation. */
export function startNavigationFocus<A extends LiveAnnouncer['announce']>(announce: A) {
  const events = new Subject<Event>()
  document.title = 'Start - Workspace'
  document.body.innerHTML = SHELL_MARKUP
  const service = initService(events, announce)
  let navigationId = 0
  const navigateTo = (url: string) => events.next(new NavigationEnd(++navigationId, url, url))
  return {
    events,
    announce,
    service,
    navigateTo,
    menuLink: byId<HTMLAnchorElement>('menu-link'),
    wrapper: byId('wrapper'),
    main: byId('ocx_main_content')
  }
}

/** The service after the first load of an application. */
export function setupNavigationFocus<A extends LiveAnnouncer['announce']>(announce: A) {
  const harness = startNavigationFocus(announce)
  harness.navigateTo('/workspace/app-a')
  return harness
}

export function teardownNavigationFocus({ service }: { service: NavigationFocusService }) {
  service.ngOnDestroy()
  document.body.innerHTML = ''
}
