import {
  flushRender,
  flushTitle,
  byId,
  interact,
  setupNavigationFocus,
  startNavigationFocus,
  setTitle,
  teardownNavigationFocus,
  trackScrollTop
} from './navigation-focus.harness'
import type { Mock } from 'vitest'

const NESTED_CONTAINERS = `
  <div class="onecx-body-wrapper" id="outer">
    <div class="onecx-body-center" id="center"><main id="ocx_main_content"></main></div>
  </div>
  <div class="onecx-body-center" id="unrelated"></div>`

describe('NavigationFocusService focus and scroll', () => {
  let h: ReturnType<typeof startNavigationFocus<Mock>>

  beforeEach(() => {
    vi.useFakeTimers()
    h = setupNavigationFocus(vi.fn().mockResolvedValue(undefined))
  })

  afterEach(() => {
    teardownNavigationFocus(h)
    vi.useRealTimers()
  })

  const visit = async (url: string, title: string) => {
    h.menuLink.focus()
    await setTitle(title)
    h.navigateTo(url)
    flushRender()
    const focused = document.activeElement
    flushTitle()
    return focused
  }

  it('given a scrolled page, when the path changes, then the main region is focused and scrolled to top', () => {
    trackScrollTop(h.wrapper, 800)
    trackScrollTop(h.main, 120)
    h.menuLink.focus()
    interact()

    h.navigateTo('/workspace/app-b')
    flushRender()

    expect(document.activeElement).toBe(h.main)
    expect(h.wrapper.scrollTop).toBe(0)
    expect(h.main.scrollTop).toBe(0)
  })

  it('given other scrolled elements, when the path changes, then only the main region and its containers reset', () => {
    document.body.innerHTML = NESTED_CONTAINERS
    const region = byId('ocx_main_content')
    const kept = [document.documentElement, document.body, byId('unrelated')]
    const reset = [byId('outer'), byId('center'), region]
    kept.concat(reset).forEach((element) => trackScrollTop(element, 300))
    interact()

    h.navigateTo('/workspace/app-b')
    flushRender()

    expect(reset.map((element) => element.scrollTop)).toEqual([0, 0, 0])
    expect(kept.map((element) => element.scrollTop)).toEqual([300, 300, 300])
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
  ])('given several candidates, when the path changes, then focus picks %s', (_, html, expectedId) => {
    document.body.innerHTML = html
    interact()

    h.navigateTo('/workspace/app-b')
    flushRender()

    expect(document.activeElement).toBe(document.getElementById(expectedId))
  })

  it('given navigations within and across MFEs, when each finishes rendering, then the main region has focus', async () => {
    interact()

    const focused = [
      await visit('/workspace/app-a/search', 'App A - Workspace'),
      await visit('/workspace/app-a/details/1', 'App A Detail - Workspace'),
      await visit('/workspace/app-b', 'App B - Workspace')
    ]

    expect(focused).toEqual([h.main, h.main, h.main])
    expect(h.announce).toHaveBeenCalledTimes(3)
  })

  it('given a main region without tabindex, when the path changes, then it is made focusable and focused', () => {
    document.body.innerHTML = '<div class="onecx-body" id="content"><p>content</p></div>'
    interact()

    h.navigateTo('/workspace/app-b')
    flushRender()

    expect(byId('content').getAttribute('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(byId('content'))
  })

  it('given focus placed inside the main region, when the path changes, then it is kept and the title announced', () => {
    interact()
    byId('inside').focus()

    h.navigateTo('/workspace/app-b')
    flushRender()
    flushTitle()

    expect(document.activeElement).toBe(byId('inside'))
    expect(h.announce).toHaveBeenCalledTimes(1)
  })

  it('given focus inside a dialog, when the path changes, then the dialog keeps it', () => {
    interact()
    byId('dialog-button').focus()

    h.navigateTo('/workspace/app-b')
    flushRender()
    flushTitle()

    expect(document.activeElement).toBe(byId('dialog-button'))
  })

  it('given focused content that is replaced late, when the title settles, then the main region takes focus', () => {
    interact()
    byId('inside').focus()
    h.navigateTo('/workspace/app-b')
    flushRender()
    expect(document.activeElement).toBe(byId('inside'))

    byId('inside').remove()
    expect(document.activeElement).toBe(document.body)
    flushTitle()

    expect(document.activeElement).toBe(h.main)
  })

  it('given focus moved elsewhere after rendering, when the title settles, then it is not moved', () => {
    interact()
    h.navigateTo('/workspace/app-b')
    flushRender()

    h.menuLink.focus()
    flushTitle()

    expect(document.activeElement).toBe(h.menuLink)
  })

  it('given a main region with a tabindex, when it takes focus, then the tabindex is kept', () => {
    h.main.setAttribute('tabindex', '0')
    interact()

    h.navigateTo('/workspace/app-b')
    flushRender()

    expect(h.main.getAttribute('tabindex')).toBe('0')
  })

  it('given a path change, when the main region takes focus, then focusing does not scroll', () => {
    const focus = vi.spyOn(h.main, 'focus')
    interact()

    h.navigateTo('/workspace/app-b')
    flushRender()

    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
  })

  it.each(['keydown', 'pointerdown'])(
    'given a widget that stops propagation, when the user causes %s on it, then the interaction still counts',
    (type) => {
      h.menuLink.addEventListener(type, (event) => event.stopPropagation())
      h.menuLink.dispatchEvent(new Event(type, { bubbles: true }))
      h.menuLink.focus()

      h.navigateTo('/workspace/app-b')
      flushRender()

      expect(document.activeElement).toBe(h.main)
    }
  )
})
