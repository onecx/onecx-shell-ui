import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { Router, provideRouter } from '@angular/router'
import { of } from 'rxjs'

import { ConfigurationService, PortalMessageService } from '@onecx/angular-integration-interface'
import { AppStateServiceMock, provideAppStateServiceMock } from '@onecx/angular-integration-interface/mocks'
import type { Workspace } from '@onecx/integration-interface'

import { PathMatch, PermissionBffService, Route, Technologies } from 'src/app/shared/generated'
import { PermissionsCacheService } from './permissions-cache.service'
import { RoutesService } from './routes.service'

export const createBffRoute = (partial: Partial<Route> = {}): Route => ({
  url: '/mfe/welcome/',
  baseUrl: '/admin/welcome/',
  remoteEntryUrl: '/mfe/welcome/remoteEntry.js',
  appId: 'onecx-welcome-ui',
  productName: 'onecx-welcome',
  productVersion: '1.9.0-rc.38',
  exposedModule: './OneCXWelcomeModule',
  pathMatch: PathMatch.prefix,
  displayName: 'OneCX Welcome',
  technology: Technologies.WebComponentModule,
  remoteName: 'onecx-welcome',
  elementName: 'ocx-welcome-component',
  endpoints: [],
  ...partial
})

const ROOT_WORKSPACE: Workspace = {
  baseUrl: '/',
  workspaceName: 'workspace',
  portalName: 'workspace',
  microfrontendRegistrations: []
}

const createCollaborators = () => ({
  portalMessageService: { error: vi.fn() },
  configurationService: { getProperty: vi.fn().mockResolvedValue('') },
  permissionsCacheService: {
    getPermissions: vi.fn((appId: string, productName: string, resolve: (a: string, p: string) => unknown) =>
      resolve(appId, productName)
    )
  },
  permissionBffService: { getPermissions: vi.fn().mockReturnValue(of({ permissions: ['P_READ'] })) }
})

/** The routes service in a workspace at '/', with no application loading. */
export async function setupRoutesService() {
  const collaborators = createCollaborators()
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(withInterceptorsFromDi()),
      provideHttpClientTesting(),
      provideAppStateServiceMock(),
      { provide: PortalMessageService, useValue: collaborators.portalMessageService },
      { provide: ConfigurationService, useValue: collaborators.configurationService },
      { provide: PermissionsCacheService, useValue: collaborators.permissionsCacheService },
      { provide: PermissionBffService, useValue: collaborators.permissionBffService }
    ]
  })
  const service = TestBed.inject(RoutesService)
  const router = TestBed.inject(Router)
  const appState = TestBed.inject(AppStateServiceMock)
  await appState.currentWorkspace$.publish(ROOT_WORKSPACE)
  await appState.globalLoading$.publish(false)

  const findRoute = (path: string) => router.config.find((route) => route.path === path)
  const activate = (path: string) => (findRoute(path)?.canActivateChild?.[0] as () => Promise<boolean>)()
  const load = async (path: string) => await findRoute(path)?.loadChildren?.()

  return { ...collaborators, service, router, appState, findRoute, activate, load }
}

export type RoutesHarness = Awaited<ReturnType<typeof setupRoutesService>>
