import { PathMatch } from 'src/app/shared/generated'
import { appRoutes, MFE_ROUTE_DATA_KEY } from 'src/app/app.routes'
import { createBffRoute, RoutesHarness, setupRoutesService } from './routes.service.harness'
import type { MockInstance } from 'vitest'

describe('RoutesService route registration', () => {
  let harness: RoutesHarness
  let log: MockInstance

  const workspacePaths = () => harness.router.config.slice(appRoutes.length, -1).map((route) => route.path)

  beforeEach(async () => {
    log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    harness = await setupRoutesService()
  })

  afterEach(() => log.mockRestore())

  it('given a workspace route, when initialized, then a lazy route describing the application is registered', async () => {
    await harness.service.init([createBffRoute()])

    expect(harness.router.config).toHaveLength(appRoutes.length + 3)
    expect(harness.findRoute('admin/welcome')).toEqual({
      path: 'admin/welcome',
      data: { module: './OneCXWelcomeModule', breadcrumb: 'OneCX Welcome', [MFE_ROUTE_DATA_KEY]: true },
      pathMatch: PathMatch.prefix,
      loadChildren: expect.any(Function),
      canActivateChild: [expect.any(Function)],
      title: 'OneCX Welcome'
    })
  })

  it('given a route without display name, when initialized, then the product name is the breadcrumb', async () => {
    await harness.service.init([createBffRoute({ displayName: '' })])

    expect(harness.findRoute('admin/welcome')?.data?.['breadcrumb']).toBe('onecx-welcome')
  })

  it('given routes of different url lengths, when initialized, then longer urls are registered first', async () => {
    await harness.service.init([
      createBffRoute({ url: undefined, baseUrl: '/no-url-1' }),
      createBffRoute({ url: '/a', baseUrl: '/short' }),
      createBffRoute({ url: undefined, baseUrl: '/no-url-2' }),
      createBffRoute({ url: '/very/long/url', baseUrl: '/long' })
    ])

    expect(workspacePaths()).toEqual(['long', 'short', 'no-url-1', 'no-url-2', ''])
  })

  it('given workspace routes, when initialized, then the registered urls are logged', async () => {
    await harness.service.init([createBffRoute({ url: '/u', baseUrl: '/b' })])

    expect(log).toHaveBeenCalledWith('🧭 Adding Workspace routes:\n\t/u -> "/b"')
  })

  it('given routes, when initialized, then every registered url is logged on its own line', async () => {
    await harness.service.init([
      createBffRoute({ url: '/long-url', baseUrl: '/b1' }),
      createBffRoute({ url: '/u2', baseUrl: '/b2' })
    ])

    expect(log).toHaveBeenCalledWith('🧭 Adding Workspace routes:\n\t/long-url -> "/b1"\n\t/u2 -> "/b2"')
  })

  it('given no route for the workspace, when initialized, then adding the fallback route is logged', async () => {
    await harness.service.init([])

    expect(log).toHaveBeenCalledWith('🧭 Adding fallback route')
  })

  it('given a route for the workspace, when initialized, then no fallback route is logged', async () => {
    await harness.service.init([createBffRoute({ baseUrl: '' })])

    expect(log).not.toHaveBeenCalledWith('🧭 Adding fallback route')
  })

  it('given a base url ending with $ and no path match, when initialized, then the route matches fully', async () => {
    harness.configurationService.getProperty.mockResolvedValue('/portal')

    await harness.service.init([createBffRoute({ baseUrl: '/portal/admin/exact$', pathMatch: undefined })])

    expect(harness.findRoute('admin/exact')?.pathMatch).toBe(PathMatch.full)
  })

  it('given a base url without $ and no path match, when initialized, then the route matches by prefix', async () => {
    harness.configurationService.getProperty.mockResolvedValue('/portal')

    await harness.service.init([createBffRoute({ baseUrl: '/portal/admin/prefix/', pathMatch: undefined })])

    expect(harness.findRoute('admin/prefix')?.pathMatch).toBe(PathMatch.prefix)
  })

  it('given no shell base href, when a base url is relative, then it is the route path', async () => {
    await harness.service.init([createBffRoute({ baseUrl: 'admin/plain' })])

    expect(harness.findRoute('admin/plain')).toBeDefined()
  })

  it('given a shell base href, when a base url does not start with it, then only the leading slash is removed', async () => {
    harness.configurationService.getProperty.mockResolvedValue('/portal')

    await harness.service.init([createBffRoute({ baseUrl: '/admin/plain' })])

    expect(harness.findRoute('admin/plain')).toBeDefined()
  })
})
