import { loadRemote } from '@module-federation/enhanced/runtime'
import { Route } from '@angular/router'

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

const fail = () => {
  throw new Error('boom')
}

describe('RoutesService content after an unsuccessful navigation', () => {
  const loadRemoteMock = loadRemote as MockedFunction<typeof loadRemote>
  let harness: RoutesHarness

  beforeEach(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    harness = await setupRoutesService()
    await harness.service.init([createBffRoute({ technology: Technologies.Angular })])
  })

  afterEach(() => vi.restoreAllMocks())

  /** Lets the lazy application register the given route and records the visibility of the content. */
  function provideApplicationRoute(route: Route) {
    loadRemoteMock.mockReset().mockResolvedValue({ OneCXWelcomeModule: [{ path: '', children: [], ...route }] })
    const visibility: boolean[] = []
    harness.service.showContent$.subscribe((visible) => visibility.push(visible))
    return visibility
  }

  it('given a lazy application whose guard refuses, when navigated to, then the content is shown again', async () => {
    const visibility = provideApplicationRoute({ canActivate: [() => false] })

    await expect(harness.router.navigateByUrl('/admin/welcome')).resolves.toBe(false)

    expect(visibility).toContain(false)
    expect(harness.service.showContent$.getValue()).toBe(true)
  })

  it('given a lazy application whose guard throws, when navigated to, then the content is shown again', async () => {
    const visibility = provideApplicationRoute({ canActivate: [fail] })

    await expect(harness.router.navigateByUrl('/admin/welcome')).rejects.toThrow('boom')

    expect(visibility).toContain(false)
    expect(harness.service.showContent$.getValue()).toBe(true)
  })

  it('given a lazy application whose resolver throws, when navigated to, then the content is shown again', async () => {
    const visibility = provideApplicationRoute({ resolve: { data: fail } })

    await expect(harness.router.navigateByUrl('/admin/welcome')).rejects.toThrow('boom')

    expect(visibility).toContain(false)
    expect(harness.service.showContent$.getValue()).toBe(true)
  })
})
