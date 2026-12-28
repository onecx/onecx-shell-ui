import { TestBed } from '@angular/core/testing'
import { NavigationSkipped, NavigationSkippedCode } from '@angular/router'

import {
  flushRender,
  flushTitle,
  interact,
  setupNavigationFocus,
  startNavigationFocus,
  teardownNavigationFocus
} from './navigation-focus.harness'
import { NavigationFocusService } from './navigation-focus.service'
import type { Mock } from 'vitest'

describe('NavigationFocusService without a relevant navigation', () => {
  let h: ReturnType<typeof startNavigationFocus<Mock>>

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    teardownNavigationFocus(h)
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  const announcer = () => vi.fn().mockResolvedValue(undefined)

  const settle = () => {
    flushRender()
    flushTitle()
  }

  const expectUntouched = () => {
    expect(document.activeElement).toBe(h.menuLink)
    expect(h.announce).not.toHaveBeenCalled()
  }

  it('given no page loaded yet, when the first navigation ends, then focus and announcements stay untouched', () => {
    h = startNavigationFocus(announcer())
    interact()
    h.menuLink.focus()

    h.navigateTo('/workspace/app-b')
    settle()

    expectUntouched()
  })

  it('given no user interaction yet, when the initial load redirects, then focus is not stolen', () => {
    h = setupNavigationFocus(announcer())
    h.menuLink.focus()

    h.navigateTo('/workspace/app-a/search')
    settle()

    expectUntouched()
  })

  it('given a pointer interaction, when the path changes, then the main region is focused', () => {
    h = setupNavigationFocus(announcer())
    document.dispatchEvent(new Event('pointerdown'))

    h.navigateTo('/workspace/app-b')
    flushRender()

    expect(document.activeElement).toBe(h.main)
  })

  it.each(['/workspace/app-a?page=2', '/workspace/app-a#section'])(
    'given a loaded page, when only query or fragment change (%s), then focus is not changed',
    (url) => {
      h = setupNavigationFocus(announcer())
      interact()
      h.menuLink.focus()

      h.navigateTo(url)
      settle()

      expectUntouched()
    }
  )

  it('given a loaded page, when a navigation is skipped, then nothing happens', () => {
    h = setupNavigationFocus(announcer())
    interact()
    h.menuLink.focus()

    h.events.next(
      new NavigationSkipped(99, '/workspace/app-b', 'same url', NavigationSkippedCode.IgnoredSameUrlNavigation)
    )
    settle()

    expectUntouched()
  })

  it('given pending work after a navigation, when destroyed, then it is cancelled', () => {
    h = setupNavigationFocus(announcer())
    interact()
    h.menuLink.focus()
    h.navigateTo('/workspace/app-b')

    h.service.ngOnDestroy()
    settle()

    expectUntouched()
  })

  it('given a service initialised twice and destroyed, when navigating, then nothing happens', () => {
    h = setupNavigationFocus(announcer())
    h.service.init()
    interact()
    h.menuLink.focus()
    h.service.ngOnDestroy()

    h.navigateTo('/workspace/app-c')
    settle()

    expectUntouched()
  })

  it('given an initialised service, when destroyed, then every document listener it added is removed', () => {
    const added = vi.spyOn(document, 'addEventListener')
    const removed = vi.spyOn(document, 'removeEventListener')
    h = startNavigationFocus(announcer())

    h.service.ngOnDestroy()

    expect(added.mock.calls.map(([type]) => type)).toEqual(['keydown', 'pointerdown'])
    expect(removed.mock.calls).toEqual(added.mock.calls)
  })

  it('given an initialised service, when the user first interacts, then its document listeners are removed', () => {
    const added = vi.spyOn(document, 'addEventListener')
    const removed = vi.spyOn(document, 'removeEventListener')
    h = startNavigationFocus(announcer())

    interact()

    expect(removed.mock.calls).toEqual(added.mock.calls)
  })

  it('given a service that was never initialised, when destroyed, then nothing fails', () => {
    h = startNavigationFocus(announcer())
    const service = TestBed.runInInjectionContext(() => new NavigationFocusService())

    expect(() => service.ngOnDestroy()).not.toThrow()
  })
})
