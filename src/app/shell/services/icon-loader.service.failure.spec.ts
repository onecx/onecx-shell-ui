import { HttpErrorResponse } from '@angular/common/http'
import { of, throwError } from 'rxjs'

import { icon, setupIconLoader } from './icon-loader.service.harness'

describe('ShellIconLoaderService with failing requests', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    delete globalThis.onecxIcons
    document.head.innerHTML = ''
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('given the backend fails, when an icon is requested, then the error is logged and nothing is cached', async () => {
    const error = new Error('BFF fail')
    const { requestIcons } = setupIconLoader({ findIcons: vi.fn(() => throwError(() => error)) })
    globalThis.onecxIcons = { home: undefined }

    await requestIcons('home')

    expect(console.error).toHaveBeenCalledWith('Error loading missing icons:', error)
    expect(Object.keys(globalThis.onecxIcons)).toEqual([])
  })

  it('given a failed request, when the icon is requested again, then it is fetched and cached', async () => {
    const findIcons = vi.fn().mockReturnValueOnce(throwError(() => new Error('BFF fail')))
    findIcons.mockReturnValue(of({ icons: [icon('home')] }))
    const { requestIcons } = setupIconLoader({ findIcons })
    await requestIcons('home')

    await requestIcons('home')

    expect(findIcons).toHaveBeenCalledTimes(2)
    expect(globalThis.onecxIcons?.['home']).toEqual(icon('home'))
  })

  it('given a waiting application, when the request fails, then it sees the icon as missing', async () => {
    const { requestIcons, iconTopic } = setupIconLoader({ findIcons: vi.fn(() => throwError(() => new Error('down'))) })
    const seen: unknown[] = []
    iconTopic.subscribe((message) => message.type === 'IconsReceived' && seen.push(globalThis.onecxIcons?.['home']))

    await requestIcons('home')

    expect(seen).toEqual([null])
    expect(Object.keys(globalThis.onecxIcons ?? {})).toEqual([])
  })

  it.each([400, 403, 404])(
    'given the backend rejects the request with %s, when the icon is requested twice, then it stays missing',
    async (status) => {
      const findIcons = vi.fn(() => throwError(() => new HttpErrorResponse({ status })))
      const { requestIcons } = setupIconLoader({ findIcons })
      await requestIcons('home')

      await requestIcons('home')

      expect(findIcons).toHaveBeenCalledTimes(1)
      expect(globalThis.onecxIcons?.['home']).toBeNull()
    }
  )

  it.each([0, 408, 429, 500])(
    'given a request failing with %s, when the icon is requested twice, then it is requested again',
    async (status) => {
      const findIcons = vi.fn(() => throwError(() => new HttpErrorResponse({ status })))
      const { requestIcons } = setupIconLoader({ findIcons })
      await requestIcons('home')

      await requestIcons('home')

      expect(findIcons).toHaveBeenCalledTimes(2)
    }
  )

  it.each([
    ['no theme is set', of(undefined)],
    ['the theme cannot be read', throwError(() => new Error('boom'))]
  ])(
    'given %s, when icons are requested, then they are cached as missing and logged once',
    async (_, currentTheme$) => {
      const findIcons = vi.fn()
      const { requestIcons } = setupIconLoader({ findIcons, currentTheme$ })
      await requestIcons('home')

      await requestIcons('home')
      await requestIcons('user')

      expect(findIcons).not.toHaveBeenCalled()
      expect(globalThis.onecxIcons).toEqual({ home: null, user: null })
      expect(console.error).toHaveBeenCalledTimes(1)
    }
  )

  it('given no theme is set, when the loader starts, then the missing theme reference is logged', async () => {
    setupIconLoader({ findIcons: vi.fn(), currentTheme$: of(undefined) })

    await vi.advanceTimersByTimeAsync(0)

    expect(console.error).toHaveBeenCalledWith('No theme reference ID available for icon requests')
  })

  it('given a theme, when the loader starts and loads an icon, then no error is logged', async () => {
    const { requestIcons } = setupIconLoader({ findIcons: vi.fn(() => of({ icons: [icon('home')] })) })

    await requestIcons('home')

    expect(console.error).not.toHaveBeenCalled()
  })

  it('given one icon that cannot be styled, when icons are requested, then the other ones are still styled', async () => {
    const findIcons = vi.fn(() => of({ icons: [icon('broken', { body: '\uD800' }), icon('home')] }))
    const { requestIcons, published } = setupIconLoader({ findIcons })

    await requestIcons('broken', 'home')

    expect(document.getElementById('onecx-icons-css')?.textContent).toContain('.onecx-theme-icon-svg-home{')
    expect(globalThis.onecxIcons?.['broken']).toBeNull()
    expect(published).toContainEqual({ type: 'IconsReceived' })
    expect(console.error).toHaveBeenCalledWith('Error styling the icon', 'broken', expect.any(URIError))
  })
})
