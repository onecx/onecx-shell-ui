import { LiveAnnouncer } from '@angular/cdk/a11y'
import { TestBed } from '@angular/core/testing'
import { Event, NavigationEnd, NavigationSkipped, NavigationSkippedCode, Router } from '@angular/router'
import { Subject } from 'rxjs'

import {
  NavigationFocusService,
  TITLE_MAX_WAIT_MS,
  TITLE_SETTLE_MS,
  createShellLiveAnnouncerElement
} from './navigation-focus.service'

describe('NavigationFocusService', () => {
  let events: Subject<Event>
  let announce: jest.Mock
  let service: NavigationFocusService
  let navigationId: number
  let menuLink: HTMLAnchorElement
  let wrapper: HTMLElement
  let main: HTMLElement

  const navigateTo = (url: string) => events.next(new NavigationEnd(++navigationId, url, url))
  const interact = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
  const flushRender = () => jest.advanceTimersByTime(0)
  const flushTitle = () => jest.advanceTimersByTime(TITLE_SETTLE_MS)
  const trackScrollTop = (element: HTMLElement, initial: number) => {
    let value = initial
    Object.defineProperty(element, 'scrollTop', {
      configurable: true,
      get: () => value,
      set: (next: number) => {
        value = next
      }
    })
  }
  const setTitle = async (title: string) => {
    document.title = title
    // MutationObserver callbacks run as microtasks
    await Promise.resolve()
  }

  beforeEach(() => {
    jest.useFakeTimers()
    navigationId = 0
    events = new Subject<Event>()
    announce = jest.fn().mockResolvedValue(undefined)
    document.title = 'Start - Workspace'
    document.body.innerHTML = `
      <nav><a id="menu-link" href="/b">Menu entry</a></nav>
      <div class="onecx-body-center" id="wrapper">
        <main class="onecx-body" id="ocx_main_content" tabindex="-1">
          <h1>Page</h1><button id="inside">Inside</button>
        </main>
      </div>
      <div role="dialog" aria-modal="true"><button id="dialog-button">OK</button></div>`
    menuLink = document.getElementById('menu-link') as HTMLAnchorElement
    wrapper = document.getElementById('wrapper') as HTMLElement
    main = document.getElementById('ocx_main_content') as HTMLElement

    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { events } },
        { provide: LiveAnnouncer, useValue: { announce } }
      ]
    })
    service = TestBed.inject(NavigationFocusService)
    service.init()
    navigateTo('/workspace/app-a')
  })

  afterEach(() => {
    service.ngOnDestroy()
    jest.useRealTimers()
    document.body.innerHTML = ''
  })

  it('moves focus to the main region, scrolls to top and announces the title after a path change', () => {
    trackScrollTop(wrapper, 800)
    trackScrollTop(main, 120)
    menuLink.focus()
    interact()

    navigateTo('/workspace/app-b')
    flushRender()

    expect(document.activeElement).toBe(main)
    expect(wrapper.scrollTop).toBe(0)
    expect(main.scrollTop).toBe(0)
    expect(announce).not.toHaveBeenCalled()

    flushTitle()
    expect(announce).toHaveBeenCalledTimes(1)
    expect(announce).toHaveBeenCalledWith('Start - Workspace', 'polite')
  })

  it('resets only the main region and its shell scroll containers, not the document', () => {
    document.body.innerHTML = `
      <div class="onecx-body-wrapper" id="outer">
        <div class="onecx-body-center" id="center"><main id="ocx_main_content"></main></div>
      </div>
      <div class="onecx-body-center" id="unrelated"></div>`
    const outer = document.getElementById('outer') as HTMLElement
    const center = document.getElementById('center') as HTMLElement
    const unrelated = document.getElementById('unrelated') as HTMLElement
    const region = document.getElementById('ocx_main_content') as HTMLElement
    for (const element of [document.documentElement, document.body, outer, center, unrelated, region]) {
      trackScrollTop(element, 300)
    }
    interact()
    navigateTo('/workspace/app-b')
    flushRender()

    expect(region.scrollTop).toBe(0)
    expect(center.scrollTop).toBe(0)
    expect(outer.scrollTop).toBe(0)
    expect(unrelated.scrollTop).toBe(300)
    expect(document.body.scrollTop).toBe(300)
    expect(document.documentElement.scrollTop).toBe(300)
  })

  it.each([
    [
      '#ocx_main_content over an earlier main',
      '<main id="other"></main><div id="ocx_main_content"></div>',
      'ocx_main_content'
    ],
    ['main over an earlier .onecx-body', '<div class="onecx-body"></div><main id="expected"></main>', 'expected'],
    [
      '.onecx-body over an earlier .onecx-no-theme-content',
      '<div class="onecx-no-theme-content"></div><div class="onecx-body" id="expected"></div>',
      'expected'
    ],
    ['.onecx-no-theme-content as last fallback', '<div class="onecx-no-theme-content" id="expected"></div>', 'expected']
  ])('picks the main region by priority, not document order: %s', (_, html, expectedId) => {
    document.body.innerHTML = html
    interact()
    navigateTo('/workspace/app-b')
    flushRender()

    expect(document.activeElement).toBe(document.getElementById(expectedId))
  })

  it('handles navigations within one MFE and across MFEs, never leaving focus on the body', async () => {
    interact()
    const titles = ['App A - Workspace', 'App A Detail - Workspace', 'App B - Workspace']
    const urls = ['/workspace/app-a/search', '/workspace/app-a/details/1', '/workspace/app-b']
    for (let i = 0; i < urls.length; i++) {
      menuLink.focus()
      await setTitle(titles[i])
      navigateTo(urls[i])
      flushRender()
      expect(document.activeElement).toBe(main)
      flushTitle()
    }
    expect(announce).toHaveBeenCalledTimes(3)
  })

  it('stays quiet on consecutive navigations with the same title, but re-announces when it changes', async () => {
    interact()
    // three path changes that all settle on the same (unchanged) title
    for (const url of ['/workspace/app-a/search', '/workspace/app-a/details/1', '/workspace/app-b']) {
      menuLink.focus()
      navigateTo(url)
      flushRender()
      expect(document.activeElement).toBe(main)
      flushTitle()
    }
    // same title every time -> announced once, not three times
    expect(announce).toHaveBeenCalledTimes(1)

    // a real change to a different title is announced again (A -> B)
    menuLink.focus()
    await setTitle('Other - Workspace')
    navigateTo('/workspace/app-c')
    flushRender()
    expect(document.activeElement).toBe(main)
    flushTitle()
    expect(announce).toHaveBeenCalledTimes(2)
    expect(announce).toHaveBeenLastCalledWith('Other - Workspace', 'polite')
  })

  it('announces the title once it is stable, after asynchronous title updates', async () => {
    interact()
    navigateTo('/workspace/app-b')
    jest.advanceTimersByTime(TITLE_SETTLE_MS - 100)
    await setTitle('Themes - Workspace')
    jest.advanceTimersByTime(TITLE_SETTLE_MS - 100)
    expect(announce).not.toHaveBeenCalled()

    jest.advanceTimersByTime(100)
    expect(announce).toHaveBeenCalledTimes(1)
    expect(announce).toHaveBeenCalledWith('Themes - Workspace', 'polite')
  })

  it('ignores head mutations that do not change the title', async () => {
    interact()
    navigateTo('/workspace/app-b')
    jest.advanceTimersByTime(TITLE_SETTLE_MS - 100)
    document.head.appendChild(document.createElement('style'))
    await Promise.resolve()
    jest.advanceTimersByTime(100)

    expect(announce).toHaveBeenCalledTimes(1)
  })

  it('announces at the latest after the maximum wait when the title keeps changing', async () => {
    interact()
    navigateTo('/workspace/app-b')
    for (let elapsed = 0; elapsed < TITLE_MAX_WAIT_MS; elapsed += TITLE_SETTLE_MS / 2) {
      await setTitle(`Title ${elapsed}`)
      jest.advanceTimersByTime(TITLE_SETTLE_MS / 2)
    }

    expect(announce).toHaveBeenCalledTimes(1)
  })

  it('announces only once for a redirect chain', () => {
    interact()
    navigateTo('/workspace/app-b')
    navigateTo('/workspace/app-b/search')
    flushRender()
    flushTitle()

    expect(announce).toHaveBeenCalledTimes(1)
  })

  it('does nothing on the first navigation', () => {
    const freshEvents = new Subject<Event>()
    const freshAnnounce = jest.fn().mockResolvedValue(undefined)
    TestBed.resetTestingModule()
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { events: freshEvents } },
        { provide: LiveAnnouncer, useValue: { announce: freshAnnounce } }
      ]
    })
    const freshService = TestBed.inject(NavigationFocusService)
    freshService.init()
    interact()
    menuLink.focus()
    freshEvents.next(new NavigationEnd(1, '/workspace/app-b', '/workspace/app-b'))
    flushRender()
    flushTitle()

    expect(document.activeElement).toBe(menuLink)
    expect(freshAnnounce).not.toHaveBeenCalled()
    freshService.ngOnDestroy()
  })

  it('does not steal focus before the user interacted (initial load redirects)', () => {
    menuLink.focus()
    navigateTo('/workspace/app-a/search')
    flushRender()
    flushTitle()

    expect(document.activeElement).toBe(menuLink)
    expect(announce).not.toHaveBeenCalled()
  })

  it('also treats a pointer interaction as user interaction', () => {
    document.dispatchEvent(new Event('pointerdown'))
    navigateTo('/workspace/app-b')
    flushRender()

    expect(document.activeElement).toBe(main)
  })

  it.each(['/workspace/app-a?page=2', '/workspace/app-a#section'])(
    'does not change focus on query or fragment only navigation (%s)',
    (url) => {
      interact()
      menuLink.focus()
      navigateTo(url)
      flushRender()
      flushTitle()

      expect(document.activeElement).toBe(menuLink)
      expect(announce).not.toHaveBeenCalled()
    }
  )

  it('does not react to skipped navigations', () => {
    interact()
    menuLink.focus()
    events.next(
      new NavigationSkipped(
        ++navigationId,
        '/workspace/app-b',
        'same url',
        NavigationSkippedCode.IgnoredSameUrlNavigation
      )
    )
    flushRender()
    flushTitle()

    expect(document.activeElement).toBe(menuLink)
    expect(announce).not.toHaveBeenCalled()
  })

  it('leaves focus that the MFE placed inside the main region', () => {
    interact()
    const inside = document.getElementById('inside') as HTMLButtonElement
    inside.focus()
    navigateTo('/workspace/app-b')
    flushRender()
    flushTitle()

    expect(document.activeElement).toBe(inside)
    expect(announce).toHaveBeenCalledTimes(1)
  })

  it('does not interrupt a dialog that manages its own focus', () => {
    interact()
    const dialogButton = document.getElementById('dialog-button') as HTMLButtonElement
    dialogButton.focus()
    navigateTo('/workspace/app-b')
    flushRender()
    flushTitle()

    expect(document.activeElement).toBe(dialogButton)
  })

  it('moves focus to the main region when it falls to the body after a late content replacement', () => {
    interact()
    const inside = document.getElementById('inside') as HTMLButtonElement
    inside.focus()
    navigateTo('/workspace/app-b')
    flushRender()
    expect(document.activeElement).toBe(inside)

    inside.remove()
    expect(document.activeElement).toBe(document.body)
    flushTitle()

    expect(document.activeElement).toBe(main)
  })

  it('does not move focus at title time when focus is still on an element', () => {
    interact()
    navigateTo('/workspace/app-b')
    flushRender()
    menuLink.focus()
    flushTitle()

    expect(document.activeElement).toBe(menuLink)
  })

  it('makes a main region without tabindex programmatically focusable', () => {
    document.body.innerHTML = '<div class="onecx-body"><p>content</p></div>'
    const body = document.querySelector<HTMLElement>('.onecx-body') as HTMLElement
    interact()
    navigateTo('/workspace/app-b')
    flushRender()

    expect(body.getAttribute('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(body)
  })

  it('still announces the title when there is no main region', () => {
    document.body.innerHTML = '<p>no main</p>'
    interact()
    navigateTo('/workspace/app-b')
    flushRender()
    flushTitle()

    expect(document.activeElement).toBe(document.body)
    expect(announce).toHaveBeenCalledTimes(1)
  })

  it('does not announce an empty title', () => {
    document.title = '  '
    interact()
    navigateTo('/workspace/app-b')
    flushRender()
    flushTitle()

    expect(announce).not.toHaveBeenCalled()
  })

  it('initialises only once and cancels pending work on destroy', () => {
    service.init()
    interact()
    menuLink.focus()
    navigateTo('/workspace/app-b')
    service.ngOnDestroy()
    flushRender()
    flushTitle()

    expect(document.activeElement).toBe(menuLink)
    expect(announce).not.toHaveBeenCalled()

    navigateTo('/workspace/app-c')
    flushRender()
    expect(document.activeElement).toBe(menuLink)
  })
})

describe('createShellLiveAnnouncerElement', () => {
  const clobberLikeAnMfe = () => {
    document.querySelectorAll('.cdk-live-announcer-element').forEach((el) => el.remove())
  }

  it('is connected, politely live, and survives an MFE creating its own announcer element', () => {
    clobberLikeAnMfe()
    document.getElementById('onecx-shell-live-announcer')?.remove()
    const el = createShellLiveAnnouncerElement(document)

    expect(el.isConnected).toBe(true)
    expect(el.getAttribute('aria-live')).toBe('polite')
    expect(el.getAttribute('aria-atomic')).toBe('true')
    expect(el.classList.contains('cdk-live-announcer-element')).toBe(false)

    clobberLikeAnMfe()
    expect(el.isConnected).toBe(true)
  })

  it('returns the element without appending it when document.body is not yet available', () => {
    // A document with no <body> (e.g. built from a fragment / before the body is parsed) must not
    // throw — the factory degrades to returning an unattached, still-correctly-configured element.
    const doc = document.implementation.createHTMLDocument('no-body')
    doc.body?.remove()
    expect(doc.body).toBeNull()

    const el = createShellLiveAnnouncerElement(doc)
    expect(el.isConnected).toBe(false)
    expect(el.id).toBe('onecx-shell-live-announcer')
    expect(el.getAttribute('aria-live')).toBe('polite')
    expect(el.getAttribute('aria-atomic')).toBe('true')
    expect(el.classList.contains('cdk-visually-hidden')).toBe(true)
  })
})
