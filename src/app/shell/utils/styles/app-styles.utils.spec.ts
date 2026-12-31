import { HttpClient } from '@angular/common/http'
import { ConfigurationService } from '@onecx/angular-integration-interface'
import { updateStylesForMfeChange } from '@onecx/angular-utils/style'

import { createBffRoute } from '../../services/routes.service.harness'
import { updateAppStyles } from './app-styles.utils'

vi.mock('@onecx/angular-utils/style', () => ({ updateStylesForMfeChange: vi.fn() }))

const DEFAULT_TIMEOUT_MS = 5000
const LONGEST_TIMER_MS = 2147483647
const NEVER_LOADED = new Promise<void>(() => undefined)

describe('updateAppStyles', () => {
  const route = createBffRoute()
  const httpClient = {} as HttpClient
  const updateStyles = vi.mocked(updateStylesForMfeChange)
  const getProperty = vi.fn()

  const update = (configuredTimeout?: string) => {
    getProperty.mockResolvedValue(configuredTimeout)
    const settled = vi.fn()
    const updated = updateAppStyles(route, httpClient, {
      getProperty
    } as Partial<ConfigurationService> as ConfigurationService)
    updated.then(settled, settled)
    return { updated, settled }
  }

  beforeEach(() => {
    vi.useFakeTimers()
    updateStyles.mockReset().mockReturnValue(NEVER_LOADED)
  })

  afterEach(() => vi.useRealTimers())

  it('given styles that load in time, when updated, then it resolves and leaves no timer running', async () => {
    updateStyles.mockResolvedValue(undefined)

    await expect(update().updated).resolves.toBeUndefined()

    expect(updateStyles).toHaveBeenCalledWith(route.productName, route.appId, httpClient, route.url)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('given styles that fail, when updated, then it rejects with their error', async () => {
    const error = new Error('style boom')
    updateStyles.mockRejectedValue(error)

    await expect(update().updated).rejects.toBe(error)
  })

  it('given a configured timeout, when the styles take longer, then it rejects after that time', async () => {
    const { updated, settled } = update('200')

    await vi.advanceTimersByTimeAsync(199)
    expect(settled).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)

    await expect(updated).rejects.toThrow(`The styles of ${route.appId} did not load within 200 ms`)
    expect(getProperty).toHaveBeenCalledWith('STYLES_LOAD_TIMEOUT_MS')
  })

  it.each([undefined, '', '${STYLES_LOAD_TIMEOUT_MS}', '5s', '0', '-1', 'Infinity', `${LONGEST_TIMER_MS + 1}`])(
    'given the unusable timeout "%s", when the styles take longer, then it rejects after the default time',
    async (configuredTimeout) => {
      const { updated, settled } = update(configuredTimeout)

      await vi.advanceTimersByTimeAsync(DEFAULT_TIMEOUT_MS - 1)
      expect(settled).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)

      await expect(updated).rejects.toThrow(`within ${DEFAULT_TIMEOUT_MS} ms`)
    }
  )

  it('given the longest possible timeout, when the default time has passed, then it still waits', async () => {
    const { settled } = update(`${LONGEST_TIMER_MS}`)

    await vi.advanceTimersByTimeAsync(DEFAULT_TIMEOUT_MS)

    expect(settled).not.toHaveBeenCalled()
  })
})
