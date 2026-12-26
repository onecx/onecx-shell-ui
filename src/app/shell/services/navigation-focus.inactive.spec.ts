import { NavigationSkipped, NavigationSkippedCode } from '@angular/router'

import {
  interact,
  setupNavigationFocus,
  startNavigationFocus,
  teardownNavigationFocus
} from './navigation-focus.fixtures'
import { TITLE_SETTLE_MS } from './navigation-focus.service'

const flushRender = () => jest.advanceTimersByTime(0)
const flushTitle = () => jest.advanceTimersByTime(TITLE_SETTLE_MS)

describe('NavigationFocusService without a relevant navigation', () => {
  let h: ReturnType<typeof startNavigationFocus<jest.Mock>>

  beforeEach(() => {
    jest.useFakeTimers()
  })

  afterEach(() => {
    teardownNavigationFocus(h)
    jest.useRealTimers()
  })

  const announcer = () => jest.fn().mockResolvedValue(undefined)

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
})
