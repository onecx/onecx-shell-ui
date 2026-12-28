import { TestBed } from '@angular/core/testing'
import { Router } from '@angular/router'
import { getLocation } from '@onecx/accelerator'
import { AppStateService, RemoteComponentsService } from '@onecx/angular-integration-interface'
import { defer, Observable, of, throwError } from 'rxjs'
import { internalShellRoute } from '../../app.routes'
import { LoadWorkspaceConfigResponse, PathMatch, WorkspaceConfigBffService } from '../../shared/generated'
import { ParametersService } from '../services/parameters.service'
import { RoutesService } from '../services/routes.service'
import { workspaceConfigInitializer } from './workspace-config-initializer'

const remote = { baseUrl: '/welcome', appId: 'welcome', productName: 'portal', remoteEntryUrl: 'remoteEntry.js' }
const response: LoadWorkspaceConfigResponse = {
  workspace: { name: 'test', baseUrl: '/', displayName: 'Test', homePage: '/welcome' },
  theme: { name: 'test', properties: '{"general":{"primary-color":"#000"}}' },
  routes: [
    {
      ...remote,
      productVersion: '1',
      pathMatch: PathMatch.prefix,
      url: '/welcome',
      displayName: 'Welcome',
      exposedModule: './Routes'
    }
  ],
  components: [{ ...remote, name: 'header', exposedModule: './Header' }],
  slots: [{ name: 'header', components: ['header'] }]
}

function configureWorkspace(
  response$: Observable<LoadWorkspaceConfigResponse> = of(response),
  isInitialized = Promise.resolve()
) {
  const loadWorkspaceConfig = vi.fn(() => response$)
  const navigate = vi.fn()
  const publishWorkspace = vi.fn().mockResolvedValue(undefined)
  const initRoutes = vi.fn().mockResolvedValue(undefined)
  const publishComponents = vi.fn().mockResolvedValue(undefined)
  const initParameters = vi.fn()
  TestBed.configureTestingModule({
    providers: [
      { provide: WorkspaceConfigBffService, useValue: { loadWorkspaceConfig } },
      {
        provide: AppStateService,
        useValue: {
          isAuthenticated$: { isInitialized },
          currentWorkspace$: { publish: publishWorkspace }
        }
      },
      { provide: RoutesService, useValue: { init: initRoutes } },
      { provide: RemoteComponentsService, useValue: { remoteComponents$: { publish: publishComponents } } },
      { provide: ParametersService, useValue: { initialize: initParameters } },
      { provide: Router, useValue: { navigate } }
    ]
  })
  return {
    loadWorkspaceConfig,
    navigate,
    publishWorkspace,
    initRoutes,
    publishComponents,
    initParameters,
    onRoutesReady: vi.fn().mockResolvedValue(undefined),
    applyTheme: vi.fn().mockResolvedValue(undefined)
  }
}

async function initialize({ onRoutesReady, applyTheme }: ReturnType<typeof configureWorkspace>) {
  const initialization = TestBed.runInInjectionContext(() => workspaceConfigInitializer(onRoutesReady, applyTheme))
  await vi.advanceTimersByTimeAsync(5000)
  await initialization
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('given an available workspace, when initialized, then it is published with routes, theme and components', async () => {
  const workspace = configureWorkspace()

  await initialize(workspace)

  expect(workspace.loadWorkspaceConfig).toHaveBeenCalledWith({ path: getLocation().applicationPath })
  expect(workspace.publishWorkspace).toHaveBeenCalledWith({
    baseUrl: '/',
    portalName: 'test',
    workspaceName: 'test',
    routes: response.routes,
    homePage: '/welcome',
    microfrontendRegistrations: [],
    displayName: 'Test',
    i18n: undefined
  })
  expect(workspace.initRoutes).toHaveBeenCalledWith(response.routes)
  expect(workspace.onRoutesReady).toHaveBeenCalled()
  expect(workspace.applyTheme).toHaveBeenCalledWith({
    name: 'test',
    properties: { general: { 'primary-color': '#000' } }
  })
  expect(workspace.publishComponents).toHaveBeenCalledWith({ components: response.components, slots: response.slots })
  expect(workspace.initParameters).toHaveBeenCalled()
})

it('given a temporarily failing backend, when initialized, then the workspace is published after retrying', async () => {
  const notYet$ = throwError(() => new Error('not yet'))
  const attempt = vi.fn((): Observable<LoadWorkspaceConfigResponse> => of(response))
  attempt.mockReturnValueOnce(notYet$).mockReturnValueOnce(notYet$).mockReturnValueOnce(notYet$)
  const workspace = configureWorkspace(defer(attempt))

  await initialize(workspace)

  expect(workspace.publishComponents).toHaveBeenCalled()
  expect(workspace.navigate).not.toHaveBeenCalled()
})

it('given a URL cleaned up during authentication, when initialized, then the cleaned path is requested', async () => {
  let authenticate!: () => void
  const workspace = configureWorkspace(of(response), new Promise<void>((resolve) => (authenticate = resolve)))
  const originalUrl = location.href
  history.replaceState(null, '', '/admin?code=secret')
  const initialization = initialize(workspace)

  history.replaceState(null, '', '/admin')
  authenticate()
  await initialization
  history.replaceState(null, '', originalUrl)

  expect(workspace.loadWorkspaceConfig).toHaveBeenCalledWith({ path: '/admin' })
})

it('given an internal shell route, when initialized, then no workspace is requested', async () => {
  const workspace = configureWorkspace()
  const originalUrl = location.href
  history.replaceState(null, '', `/${internalShellRoute}/about-shell`)

  await initialize(workspace)
  history.replaceState(null, '', originalUrl)

  expect(workspace.loadWorkspaceConfig).not.toHaveBeenCalled()
})

it('given an unavailable workspace, when initialized, then the error page is opened without publishing', async () => {
  let attempts = 0
  const workspace = configureWorkspace(
    throwError(() => {
      attempts++
      return new Error('Workspace unavailable')
    })
  )

  await initialize(workspace)

  expect(attempts).toBe(4)

  expect(workspace.navigate).toHaveBeenCalledWith(['portal-initialization-error-page'], expect.anything())
  expect(workspace.initRoutes).not.toHaveBeenCalled()
  expect(workspace.publishComponents).not.toHaveBeenCalled()
  expect(workspace.initParameters).not.toHaveBeenCalled()
})
