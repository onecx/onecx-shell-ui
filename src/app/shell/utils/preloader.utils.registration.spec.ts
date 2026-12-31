import { loadRemote, registerRemotes } from '@module-federation/enhanced/runtime'

import { angular21Preloader, loadPreloaderModule } from './preloader.utils'

vi.mock('@module-federation/enhanced/runtime', () => ({ registerRemotes: vi.fn(), loadRemote: vi.fn() }))

describe('loading a preloader whose registration fails', () => {
  const error = new Error('registration failed')

  beforeEach(() => {
    window.onecxPreloaders = {}
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.mocked(registerRemotes).mockImplementationOnce(() => {
      throw error
    })
    vi.mocked(loadRemote).mockImplementation(async () => {
      window.onecxPreloaders[angular21Preloader.windowKey] = true
      return {}
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('given a failing registration, when loaded, then it is logged like a failed load', async () => {
    await expect(loadPreloaderModule(angular21Preloader)).rejects.toBe(error)

    expect(console.warn).toHaveBeenCalledWith('Could not load preloader: angular-21')
    expect(console.error).toHaveBeenCalledWith(error)
    expect(window.onecxPreloaders).toEqual({})
  })

  it('given a failed registration, when loaded again, then the preloader becomes ready', async () => {
    await expect(loadPreloaderModule(angular21Preloader)).rejects.toBe(error)

    await loadPreloaderModule(angular21Preloader)

    expect(window.onecxPreloaders).toEqual({ 'angular-21': true })
  })
})
