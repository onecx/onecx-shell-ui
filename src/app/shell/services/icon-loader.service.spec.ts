import { Observable, of, throwError } from 'rxjs'

import { icon, IconMessage, setupIconLoader } from './icon-loader.service.harness'

const iconCss = () => document.getElementById('onecx-icons-css')?.textContent ?? ''

const cssRule = (selector: string) =>
  iconCss()
    .split('}')
    .find((rule) => rule.includes(selector)) ?? ''

const decodedSvg = () => {
  const bytes = atob(/base64,([^"]+)"/.exec(iconCss())?.[1] ?? '')
  return new TextDecoder().decode(Uint8Array.from(bytes, (byte) => byte.codePointAt(0) as number))
}

describe('ShellIconLoaderService', () => {
  const findIcons = vi.fn()
  let published: IconMessage[]
  let requestIcons: (...names: string[]) => Promise<void>

  const init = (currentTheme$?: Observable<unknown>) => {
    ;({ published, requestIcons } = setupIconLoader({ findIcons, currentTheme$ }))
  }

  beforeEach(() => {
    vi.useFakeTimers()
    findIcons.mockReset().mockReturnValue(of({ icons: [icon('home')] }))
    delete globalThis.onecxIcons
    document.head.innerHTML = ''
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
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

  it('given an icon with characters outside Latin1, when requested, then its data URI decodes to the SVG', async () => {
    findIcons.mockReturnValue(of({ icons: [icon('home', { body: '<text>€ ü 😀</text>' })] }))
    init()

    await requestIcons('home')

    expect(decodedSvg()).toContain('<text>€ ü 😀</text></svg>')
    expect(published).toContainEqual({ type: 'IconsReceived' })
  })

  it('given an ASCII icon, when it is requested, then its data URI is the plain base64 of the SVG', async () => {
    init()

    await requestIcons('home')

    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16"><path /></svg>'
    expect(cssRule('.onecx-theme-icon-svg-home{')).toContain(`data:image/svg+xml;base64,${btoa(svg)}"`)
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

  it('given an icon the backend does not have, when requested twice, then it is fetched once', async () => {
    init()
    await requestIcons('missing')

    await requestIcons('missing')

    expect(findIcons).toHaveBeenCalledTimes(1)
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

  it('given the theme cannot be read, when initialized, then the error is logged', async () => {
    const error = new Error('boom')
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    init(throwError(() => error))
    await vi.advanceTimersByTimeAsync(0)

    expect(log).toHaveBeenCalledWith('Error fetching current theme during initialization:', error)
  })
})
