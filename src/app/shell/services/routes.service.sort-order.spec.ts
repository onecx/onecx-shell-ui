import { loadRemote } from '@module-federation/enhanced/runtime'

import { appRoutes } from 'src/app/app.routes'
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

describe('RoutesService route order', () => {
  const loadRemoteMock = loadRemote as MockedFunction<typeof loadRemote>
  const createRoute = (name: string, baseUrl: string, url: string) =>
    createBffRoute({
      appId: name,
      productName: name,
      remoteName: name,
      baseUrl,
      url,
      technology: Technologies.Angular
    })
  const workspace = createRoute('workspace', '/admin/workspace', 'http://h/mfe/ws/')
  const dashboard = createRoute('dashboard', '/admin', 'http://h/mfe/admin-dashboard-ui/')
  let harness: RoutesHarness

  const workspacePaths = () => harness.router.config.slice(appRoutes.length, -2).map((route) => route.path)

  beforeEach(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    loadRemoteMock.mockReset().mockResolvedValue({ OneCXWelcomeModule: [{ path: '', children: [] }] })
    harness = await setupRoutesService()
  })

  afterEach(() => vi.restoreAllMocks())

  it('given a shorter path with a longer remote url, when initialized, then the longer path is first', async () => {
    await harness.service.init([dashboard, workspace])

    expect(workspacePaths()).toEqual(['admin/workspace', 'admin'])
  })

  it('given nested workspace routes, when the longer path is opened, then only its remote is loaded', async () => {
    await harness.service.init([dashboard, workspace])

    await harness.router.navigateByUrl('/admin/workspace')

    expect(loadRemoteMock.mock.calls).toEqual([['workspace|workspace/OneCXWelcomeModule']])
  })

  it('given paths of equal length, when initialized, then they keep their order', async () => {
    await harness.service.init([
      createRoute('first', '/aaa', 'u'),
      createRoute('second', '/bbb/', 'http://h/mfe/much-longer-url/'),
      createRoute('third', 'ccc', 'uu')
    ])

    expect(workspacePaths()).toEqual(['aaa', 'bbb', 'ccc'])
  })
})
