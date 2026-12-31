import { loadRemote } from '@module-federation/enhanced/runtime'

import { Technologies } from 'src/app/shared/generated'
import { createBffRoute, RoutesHarness, setupRoutesService } from './routes.service.harness'
import type { MockedFunction } from 'vitest'

vi.mock('@module-federation/enhanced/runtime', () => ({
  loadRemote: vi.fn(),
  registerRemotes: vi.fn()
}))

vi.mock('@onecx/angular-utils/style', () => ({
  updateStylesForMfeChange: vi.fn(() => Promise.resolve())
}))

describe('RoutesService requested path of a failed load', () => {
  const loadRemoteMock = loadRemote as MockedFunction<typeof loadRemote>
  let harness: RoutesHarness

  const errorPageUrl = (path: string) => `/remote-loading-error-page;requestedApplicationPath=${path}`

  beforeEach(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    window.history.replaceState({}, '', '/x')
    loadRemoteMock.mockReset().mockRejectedValue(new Error('boom'))
    harness = await setupRoutesService()
    await harness.service.init([createBffRoute({ baseUrl: '/failing', technology: Technologies.Angular })])
  })

  afterEach(() => {
    window.history.replaceState({}, '', '/')
    vi.restoreAllMocks()
  })

  it('given another current url, when a navigation fails to load, then its url is the requested path', async () => {
    const navigate = vi.spyOn(harness.router, 'navigate').mockResolvedValue(true)

    await expect(harness.router.navigateByUrl('/failing/page?a=1')).rejects.toThrow('boom')

    expect(navigate).toHaveBeenCalledWith([
      'remote-loading-error-page',
      { requestedApplicationPath: '/failing/page?a=1' }
    ])
  })

  it('given the shell error page, when a navigation fails to load, then the error page names its path', async () => {
    await harness.router.navigateByUrl('/failing').catch(() => undefined)

    await vi.waitFor(() => expect(harness.router.url).toBe(errorPageUrl('%2Ffailing')))
  })

  it('given no navigation, when loading fails, then the current location is the requested path', async () => {
    const navigate = vi.spyOn(harness.router, 'navigate').mockResolvedValue(true)

    await expect(harness.load('failing')).rejects.toThrow('boom')

    expect(navigate).toHaveBeenCalledWith(['remote-loading-error-page', { requestedApplicationPath: '/x' }])
  })
})
