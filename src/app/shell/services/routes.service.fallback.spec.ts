import { appRoutes } from 'src/app/app.routes'
import { HomeModule } from 'src/app/home/home.module'
import { NotFoundModule } from 'src/app/not-found/not-found.module'
import { PathMatch } from 'src/app/shared/generated'
import { createBffRoute, RoutesHarness, setupRoutesService } from './routes.service.harness'

describe('RoutesService default and fallback routes', () => {
  let harness: RoutesHarness

  const notFoundCount = 1
  const fallbackCount = 1

  beforeEach(async () => {
    harness = await setupRoutesService()
  })

  it('given no workspace routes, when initialized, then the shell, fallback and not found routes are registered', async () => {
    await harness.service.init([])

    expect(harness.router.config).toHaveLength(appRoutes.length + fallbackCount + notFoundCount)
    expect(harness.findRoute('**')).toBeDefined()
    expect(harness.findRoute('portal-initialization-error-page')).toBeDefined()
    expect(harness.findRoute('remote-loading-error-page')).toBeDefined()
  })

  it('given a workspace without home page, when initialized, then the root path fully matches the home module', async () => {
    await harness.service.init([])

    expect(harness.findRoute('')?.pathMatch).toBe(PathMatch.full)
    expect(harness.findRoute('')?.redirectTo).toBeUndefined()
    await expect(harness.load('')).resolves.toBe(HomeModule)
  })

  it('given an unknown url, when the catch all route is loaded, then the not found module is provided', async () => {
    await harness.service.init([])

    await expect(harness.load('**')).resolves.toBe(NotFoundModule)
  })

  it('given any workspace, when initialized, then the catch all route is the last one and has the not found title', async () => {
    await harness.service.init([])

    expect(harness.router.config.at(-1)).toMatchObject({ path: '**', title: 'PAGE_TITLES.NOT_FOUND' })
  })

  it('given a workspace with home page, when initialized, then the root path redirects to it', async () => {
    await harness.appState.currentWorkspace$.publish({
      baseUrl: '/',
      homePage: 'custom-welcome',
      workspaceName: 'workspace',
      portalName: 'workspace',
      microfrontendRegistrations: []
    })

    await harness.service.init([])

    expect(harness.router.config).toHaveLength(appRoutes.length + fallbackCount + notFoundCount)
    expect(harness.findRoute('')?.redirectTo).toBe('custom-welcome')
    expect(harness.findRoute('')?.pathMatch).toBe(PathMatch.full)
  })

  it('given only other workspace routes, when initialized, then a fallback route is added', async () => {
    await harness.service.init([createBffRoute()])

    expect(harness.router.config).toHaveLength(appRoutes.length + 1 + fallbackCount + notFoundCount)
  })

  it('given a route for the workspace root, when initialized, then no fallback route is added', async () => {
    await harness.service.init([createBffRoute({ baseUrl: '' })])

    expect(harness.router.config).toHaveLength(appRoutes.length + 1 + notFoundCount)
  })
})
