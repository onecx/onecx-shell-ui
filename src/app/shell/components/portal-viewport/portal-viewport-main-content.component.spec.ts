import { LiveAnnouncer } from '@angular/cdk/a11y'
import { TestBed } from '@angular/core/testing'
import { BehaviorSubject } from 'rxjs'

import { LOADING_ANNOUNCE_DELAY_MS } from '../app-loading-spinner/app-loading-spinner.component'
import { renderViewport, ViewportSetup } from './portal-viewport.harness'

const renderThemed = (routesService: ViewportSetup['routesService']) => {
  const viewport = renderViewport({ theme: { name: 'plain' }, routesService })
  return { ...viewport, main: () => viewport.root.querySelector('main') as HTMLElement }
}

describe('PortalViewportComponent skip link and main landmark', () => {
  const originalUrl = `${globalThis.location.pathname}${globalThis.location.search}`

  afterEach(() => {
    jest.restoreAllMocks()
    globalThis.history.pushState({}, '', originalUrl)
  })

  it('given no theme, when rendered, then the skip link comes first and one main landmark exists', () => {
    const { root } = renderViewport()

    expect(root.firstElementChild?.matches('a.onecx-skip-link')).toBe(true)
    expect(root.querySelectorAll('main')).toHaveLength(1)
    expect(root.querySelector('main')?.getAttribute('tabindex')).toBe('-1')
  })

  it('given a global error, when rendered, then exactly one main landmark holds the error page', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const { fixture, globalError$, root } = renderViewport()

    globalError$.next('failed')
    fixture.detectChanges()

    expect(root.querySelectorAll('main')).toHaveLength(1)
    expect(root.querySelector('main ocx-shell-error')).not.toBeNull()
  })

  it('given a rendered viewport, when the SPA navigates, then the skip link follows the URL', () => {
    const { fixture, root } = renderViewport()

    globalThis.history.pushState({}, '', '/other')
    fixture.detectChanges()

    expect(root.querySelector('a.onecx-skip-link')?.getAttribute('href')).toBe('/other#ocx_main_content')
  })

  it('given a rendered viewport, when the skip link is clicked, then the main element is focused', () => {
    const { root } = renderViewport()
    const link = root.querySelector('a.onecx-skip-link') as HTMLAnchorElement
    const event = new MouseEvent('click', { bubbles: true, cancelable: true })

    link.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(root.querySelector('main'))
    expect(link.getAttribute('href')).toContain('#ocx_main_content')
  })
})

describe('PortalViewportComponent loading state', () => {
  afterEach(() => {
    jest.restoreAllMocks()
    jest.useRealTimers()
  })

  it('given content still loading, when rendered, then the main region is busy with a hidden spinner', () => {
    const { main } = renderThemed({ showContent$: new BehaviorSubject(false) })

    const spinner = main().querySelector('[data-testid="ocx-shell-loading-spinner"]')

    expect(main().getAttribute('aria-busy')).toBe('true')
    expect(main().getAttribute('id')).toBe('ocx_main_content')
    expect(spinner?.getAttribute('aria-hidden')).toBe('true')
    expect(main().querySelector('[aria-live], [role="status"], [role="alert"]')).toBeNull()
    expect(main().querySelector('router-outlet')).toBeNull()
  })

  it('given content still loading, when it is shown, then busy state and spinner are removed', () => {
    const showContent$ = new BehaviorSubject(false)
    const { fixture, main } = renderThemed({ showContent$ })

    showContent$.next(true)
    fixture.detectChanges()

    expect(main().hasAttribute('aria-busy')).toBe(false)
    expect(main().querySelector('ocx-shell-loading-spinner')).toBeNull()
    expect(main().querySelector('router-outlet')).not.toBeNull()
  })

  it('given no routes service, when rendered, then the main region is not busy', () => {
    const { main } = renderThemed(null)

    expect(main().hasAttribute('aria-busy')).toBe(false)
    expect(main().querySelector('router-outlet')).not.toBeNull()
  })

  it('given loading is signalled repeatedly, when time passes, then "Loading" is announced once', async () => {
    jest.useFakeTimers()
    const showContent$ = new BehaviorSubject(false)
    const { fixture } = renderThemed({ showContent$ })
    const announce = jest.spyOn(TestBed.inject(LiveAnnouncer), 'announce').mockResolvedValue()

    showContent$.next(false)
    fixture.detectChanges()
    await jest.advanceTimersByTimeAsync(5 * LOADING_ANNOUNCE_DELAY_MS)

    expect(announce).toHaveBeenCalledTimes(1)
    expect(announce).toHaveBeenCalledWith('LOADING', 'polite')
  })
})
