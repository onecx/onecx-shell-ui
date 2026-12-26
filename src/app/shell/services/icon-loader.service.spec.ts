/**
 * @jest-environment jsdom
 */
import { TestBed } from '@angular/core/testing'
import { Observable, of, throwError } from 'rxjs'

import { FakeTopic } from '@onecx/accelerator'
import { IconService, ThemeService } from '@onecx/angular-integration-interface'
import { IconCache } from '@onecx/integration-interface'

import { IconBffService } from 'src/app/shared/generated'
import { ShellIconLoaderService } from './icon-loader.service'

type IconMessage = { type: 'IconRequested'; name: string } | { type: 'IconsReceived' }

const icon = (name: string, size: Partial<IconCache> = {}) => ({ name, body: '<path />', ...size }) as IconCache

const iconCss = () => document.getElementById('onecx-icons-css')?.textContent ?? ''

const cssRule = (selector: string) =>
  iconCss()
    .split('}')
    .find((rule) => rule.includes(selector)) ?? ''

const decodedSvg = () => atob(/base64,([^"]+)"/.exec(iconCss())?.[1] ?? '')

describe('ShellIconLoaderService', () => {
  const findIcons = jest.fn()
  let iconTopic: FakeTopic<IconMessage>
  let published: IconMessage[]

  const init = (currentTheme$: Observable<unknown> = of({ name: 'dark' })) => {
    TestBed.configureTestingModule({
      providers: [
        { provide: IconService, useValue: { iconTopic } },
        { provide: ThemeService, useValue: { currentTheme$ } },
        { provide: IconBffService, useValue: { findIconsByNamesAndRefId: findIcons } }
      ]
    })
    TestBed.inject(ShellIconLoaderService).init()
  }

  const requestIcons = async (...names: string[]) => {
    names.forEach((name) => iconTopic.publish({ type: 'IconRequested', name }))
    await jest.advanceTimersByTimeAsync(100)
  }

  beforeEach(() => {
    jest.useFakeTimers()
    findIcons.mockReset().mockReturnValue(of({ icons: [icon('home')] }))
    iconTopic = new FakeTopic<IconMessage>()
    published = []
    iconTopic.subscribe((message) => published.push(message))
    delete globalThis.onecxIcons
    document.head.innerHTML = ''
  })

  afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
  })

  it('given a current theme, when an icon is requested, then it is fetched for that theme', async () => {
    init()

    await requestIcons('home')

    expect(findIcons).toHaveBeenCalledWith('dark', { names: ['home'] })
  })

  it('given two icons requested together, when they are loaded, then one request asks for both', async () => {
    init()

    await requestIcons('home', 'user')

    expect(findIcons.mock.calls).toEqual([['dark', { names: ['home', 'user'] }]])
  })

  it('given the icon exists, when it is requested, then it is cached globally', async () => {
    init()

    await requestIcons('home')

    expect(globalThis.onecxIcons?.['home']).toEqual(icon('home'))
  })

  it('given the icon exists, when it is requested, then receipt is announced', async () => {
    init()

    await requestIcons('home')

    expect(published).toContainEqual({ type: 'IconsReceived' })
  })

  it.each([
    ['svg', '.onecx-theme-icon-svg-home{', 'mask:var(--onecx-icon) no-repeat center/contain;'],
    ['background', '.onecx-theme-icon-background-home{', 'background:url("data:image/svg+xml;base64,'],
    [
      'background-before',
      '.onecx-theme-icon-background-before-home::before{',
      'background:url("data:image/svg+xml;base64,'
    ]
  ])(
    'given the icon exists, when it is requested, then a %s style class draws it',
    async (_, selector, declaration) => {
      init()

      await requestIcons('home')

      expect(cssRule(selector)).toContain(declaration)
    }
  )

  it('given an icon without size, when it is requested, then it is rendered 16 by 16', async () => {
    init()

    await requestIcons('home')

    expect(decodedSvg()).toContain('viewBox="0 0 16 16" width="16" height="16"><path /></svg>')
  })

  it('given an icon with a size, when it is requested, then it is rendered in that size', async () => {
    findIcons.mockReturnValue(of({ icons: [icon('home', { width: 24, height: 32 })] }))
    init()

    await requestIcons('home')

    expect(decodedSvg()).toContain('viewBox="0 0 24 32" width="24" height="32">')
  })

  it('given an icon without body, when it is requested, then no style is added', async () => {
    findIcons.mockReturnValue(of({ icons: [icon('home', { body: undefined })] }))
    init()

    await requestIcons('home')

    expect(iconCss().trim()).toBe('')
  })

  it('given earlier loaded styles, when another icon is requested, then both share one style element', async () => {
    findIcons.mockReturnValueOnce(of({ icons: [icon('home')] })).mockReturnValueOnce(of({ icons: [icon('user')] }))
    init()
    await requestIcons('home')

    await requestIcons('user')

    expect(document.querySelectorAll('#onecx-icons-css')).toHaveLength(1)
    expect(iconCss()).toContain('.onecx-theme-icon-svg-home{')
    expect(iconCss()).toContain('.onecx-theme-icon-svg-user{')
  })

  it('given a cached icon, when it is requested again, then nothing is fetched or announced', async () => {
    globalThis.onecxIcons = { home: icon('home') }
    init()

    await requestIcons('home')

    expect(findIcons).not.toHaveBeenCalled()
    expect(published).not.toContainEqual({ type: 'IconsReceived' })
  })

  it.each([
    ['an empty icon list', { icons: [] }],
    ['no response body', undefined]
  ])('given the backend returns %s, when an icon is requested, then it is cached as null', async (_, response) => {
    findIcons.mockReturnValue(of(response))
    init()

    await requestIcons('home')

    expect(globalThis.onecxIcons?.['home']).toBeNull()
  })

  it('given the backend fails, when an icon is requested, then the error is logged and null is cached', async () => {
    const error = new Error('BFF fail')
    findIcons.mockReturnValue(throwError(() => error))
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    init()

    await requestIcons('home')

    expect(log).toHaveBeenCalledWith('Error loading missing icons:', error)
    expect(globalThis.onecxIcons?.['home']).toBeNull()
  })

  it('given no theme is set, when an icon is requested, then null is cached without a backend call', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    init(of(undefined))

    await requestIcons('home')

    expect(findIcons).not.toHaveBeenCalled()
    expect(globalThis.onecxIcons?.['home']).toBeNull()
    expect(iconCss().trim()).toBe('')
  })

  it('given the theme cannot be read, when initialized, then the error is logged', async () => {
    const error = new Error('boom')
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined)

    init(throwError(() => error))
    await jest.advanceTimersByTimeAsync(0)

    expect(log).toHaveBeenCalledWith('Error fetching current theme during initialization:', error)
  })

  it('given the theme cannot be read, when an icon is requested, then null is cached without a backend call', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    init(throwError(() => new Error('boom')))

    await requestIcons('home')

    expect(findIcons).not.toHaveBeenCalled()
    expect(globalThis.onecxIcons?.['home']).toBeNull()
  })
})
