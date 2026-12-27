import { TestBed } from '@angular/core/testing'
import { Router } from '@angular/router'
import { loadRemote } from '@module-federation/enhanced/runtime'
import { AppStateService, RemoteComponentsService } from '@onecx/angular-integration-interface'
import { setImmediate } from 'node:timers/promises'
import { of, throwError } from 'rxjs'
import { internalShellRoute } from '../../app.routes'
import { LoadWorkspaceConfigResponse, PathMatch, WorkspaceConfigBffService } from '../../shared/generated'
import { ParametersService } from '../services/parameters.service'
import { RoutesService } from '../services/routes.service'
import { angular21Preloader, react19Preloader } from './preloader.utils'
import { workspaceConfigInitializer } from './workspace-config-initializer'

vi.mock('@module-federation/enhanced/runtime', () => ({ registerRemotes: vi.fn(), loadRemote: vi.fn() }))

const remote = { baseUrl: '/welcome', appId: 'welcome', productName: 'portal', remoteEntryUrl: 'remoteEntry.js' }
const workspace: LoadWorkspaceConfigResponse = {
  workspace: { name: 'test', baseUrl: '/' },
  theme: { name: 'test', properties: '{}' },
  routes: [
    {
      ...remote,
      productVersion: '1',
      pathMatch: PathMatch.prefix,
      url: '/welcome',
      displayName: 'Welcome',
      exposedModule: './Routes',
      shareScope: 'angular_21'
    }
  ],
  components: [{ ...remote, name: 'header', exposedModule: './Header', shareScope: 'react_19' }],
  slots: [{ name: 'header', components: ['header'] }]
}

function configureWorkspace(response = of(workspace)) {
  const loadWorkspaceConfig = vi.fn(() => response)
  const navigate = vi.fn()
  const initRoutes = vi.fn().mockResolvedValue(undefined)
  const publishComponents = vi.fn().mockResolvedValue(undefined)
  TestBed.configureTestingModule({
    providers: [
      { provide: WorkspaceConfigBffService, useValue: { loadWorkspaceConfig } },
      {
        provide: AppStateService,
        useValue: { isAuthenticated$: { isInitialized: Promise.resolve() }, currentWorkspace$: { publish: vi.fn() } }
      },
      { provide: RoutesService, useValue: { init: initRoutes } },
      { provide: RemoteComponentsService, useValue: { remoteComponents$: { publish: publishComponents } } },
      { provide: ParametersService, useValue: { initialize: vi.fn() } },
      { provide: Router, useValue: { navigate } }
    ]
  })
  return { initRoutes, publishComponents, loadWorkspaceConfig, navigate }
}

function pendingRemote() {
  let resolve!: (value: string) => void
  const promise = new Promise<string>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function pauseRemoteLoads() {
  window.onecxPreloaders = {}
  const route = pendingRemote()
  const slot = pendingRemote()
  const remotes = new Map([
    [`${angular21Preloader.name}/${angular21Preloader.exposedModule}`, route.promise],
    [`${react19Preloader.name}/${react19Preloader.exposedModule}`, slot.promise]
  ])
  vi.mocked(loadRemote).mockImplementation((name) => {
    const loading = remotes.get(name)
    if (!loading) throw new Error(`Unexpected remote: ${name}`)
    return loading
  })
  return { route, slot }
}

it('given different route and slot scopes, when preloaders are pending, then nothing is published', async () => {
  const { initRoutes, publishComponents } = configureWorkspace()
  const { route, slot } = pauseRemoteLoads()
  const initialization = TestBed.runInInjectionContext(() => workspaceConfigInitializer(vi.fn(), vi.fn()))

  await setImmediate()
  expect(loadRemote).toHaveBeenCalledWith(`${angular21Preloader.name}/${angular21Preloader.exposedModule}`)
  expect(loadRemote).toHaveBeenCalledWith(`${react19Preloader.name}/${react19Preloader.exposedModule}`)
  window.onecxPreloaders[angular21Preloader.windowKey] = true
  route.resolve('Angular')
  await setImmediate()
  expect(initRoutes).not.toHaveBeenCalled()
  expect(publishComponents).not.toHaveBeenCalled()

  window.onecxPreloaders[react19Preloader.windowKey] = true
  slot.resolve('React')
  await initialization
  expect(initRoutes).toHaveBeenCalledWith(workspace.routes)
  expect(publishComponents).toHaveBeenCalledWith({ components: workspace.components, slots: workspace.slots })
})

it('given an internal shell route, when initialized, then no workspace is requested', async () => {
  const { loadWorkspaceConfig } = configureWorkspace()
  const originalUrl = location.href
  try {
    history.replaceState(null, '', `/${internalShellRoute}/about-shell`)
    await TestBed.runInInjectionContext(() => workspaceConfigInitializer(vi.fn(), vi.fn()))
    expect(loadWorkspaceConfig).not.toHaveBeenCalled()
  } finally {
    history.replaceState(null, '', originalUrl)
  }
})

it('given an unavailable workspace, when initialized, then the error page is opened without remotes', async () => {
  const unavailable = throwError(() => new Error('Workspace unavailable'))
  const { initRoutes, publishComponents, navigate } = configureWorkspace(unavailable)
  await TestBed.runInInjectionContext(() => workspaceConfigInitializer(vi.fn(), vi.fn()))
  expect(navigate).toHaveBeenCalledWith(['portal-initialization-error-page'], expect.anything())
  expect(initRoutes).not.toHaveBeenCalled()
  expect(publishComponents).not.toHaveBeenCalled()
})

describe('given a failing preloader', () => {
  const angular21Remote = `${angular21Preloader.name}/${angular21Preloader.exposedModule}`

  beforeEach(() => {
    window.onecxPreloaders = {}
    vi.useFakeTimers()
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  function failAngular21(times: number) {
    let failures = 0
    vi.mocked(loadRemote).mockImplementation(async (id) => {
      if (id === angular21Remote && failures++ < times) throw new Error('Preloader unavailable')
      const preloader = id === angular21Remote ? angular21Preloader : react19Preloader
      window.onecxPreloaders[preloader.windowKey] = true
      return {}
    })
  }

  async function initialize() {
    const initialization = TestBed.runInInjectionContext(() => workspaceConfigInitializer(vi.fn(), vi.fn()))
    await vi.advanceTimersByTimeAsync(5000)
    await initialization
  }

  it('when a retry succeeds, then the remotes are published', async () => {
    const { initRoutes, publishComponents, navigate } = configureWorkspace()
    failAngular21(3)

    await initialize()

    expect(initRoutes).toHaveBeenCalledWith(workspace.routes)
    expect(publishComponents).toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('when all retries fail, then the error page is opened without publishing remotes', async () => {
    const { initRoutes, publishComponents, navigate } = configureWorkspace()
    failAngular21(Infinity)

    await initialize()

    expect(navigate).toHaveBeenCalledWith(['portal-initialization-error-page'], {
      fragment: expect.stringContaining('message=Preloader+unavailable')
    })
    expect(initRoutes).not.toHaveBeenCalled()
    expect(publishComponents).not.toHaveBeenCalled()
  })
})
