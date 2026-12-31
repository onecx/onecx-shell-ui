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

  it.each([
    ['no theme is set', of(undefined)],
    ['the theme cannot be read', throwError(() => new Error('boom'))]
  ])('given %s, when an icon is requested, then nothing is fetched or cached', async (_, currentTheme$) => {
    const findIcons = vi.fn()
    const { requestIcons } = setupIconLoader({ findIcons, currentTheme$ })

    await requestIcons('home')

    expect(findIcons).not.toHaveBeenCalled()
    expect(Object.keys(globalThis.onecxIcons ?? {})).toEqual([])
    expect(document.getElementById('onecx-icons-css')).toBeNull()
  })

  it('given no theme is set, when an icon is requested, then only the missing theme reference is logged', async () => {
    const { requestIcons } = setupIconLoader({ findIcons: vi.fn(), currentTheme$: of(undefined) })

    await requestIcons('home')

    expect(vi.mocked(console.error).mock.calls).toEqual([
      ['Error loading missing icons:', new Error('No theme reference ID available for icon request')]
    ])
  })
})
