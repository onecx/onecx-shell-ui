import { appRoutes } from 'src/app/app.routes'
import type { Workspace } from '@onecx/integration-interface'
import { createBffRoute, RoutesHarness, setupRoutesService } from './routes.service.harness'

describe('RoutesService route for the workspace', () => {
  let harness: RoutesHarness

  const notFoundCount = 1

  beforeEach(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    harness = await setupRoutesService()
  })

  afterEach(() => vi.restoreAllMocks())

  it.each([
    ['/admin', 'admin'],
    ['admin', '/admin'],
    ['/admin/', '/admin'],
    ['/admin', '/admin$']
  ])('given the workspace base %s and a route %s, when initialized, then no fallback is added', async (base, route) => {
    await harness.appState.currentWorkspace$.publish({ baseUrl: base } as Workspace)

    await harness.service.init([createBffRoute({ baseUrl: route })])

    expect(harness.router.config).toHaveLength(appRoutes.length + 1 + notFoundCount)
  })

  it('given no route for the workspace base, when initialized, then the fallback route is added', async () => {
    await harness.appState.currentWorkspace$.publish({ baseUrl: '/admin' } as Workspace)

    await harness.service.init([createBffRoute({ baseUrl: '/admin/welcome' })])

    expect(harness.findRoute('admin')?.pathMatch).toBe('full')
  })
})
