import { inject } from '@angular/core'
import { Router } from '@angular/router'
import { getLocation } from '@onecx/accelerator'
import { AppStateService, RemoteComponentsService } from '@onecx/angular-integration-interface'
import type { Theme } from '@onecx/integration-interface'
import { catchError, defer, firstValueFrom, map, retry } from 'rxjs'
import { internalShellRoute } from '../../app.routes'
import { LoadWorkspaceConfigResponse, WorkspaceConfigBffService } from '../../shared/generated'
import { ParametersService } from '../services/parameters.service'
import { RoutesService } from '../services/routes.service'
import { initializationErrorHandler } from './initialization-error-handler.utils'
import { loadPreloadersForWorkspace } from './preloader.utils'
import { mapSlots } from './slot-names-mapper'

function publishCurrentWorkspace(service: AppStateService, { workspace, routes }: LoadWorkspaceConfigResponse) {
  return service.currentWorkspace$.publish({
    baseUrl: workspace.baseUrl,
    portalName: workspace.name,
    workspaceName: workspace.name,
    routes,
    homePage: workspace.homePage,
    microfrontendRegistrations: [],
    displayName: workspace.displayName,
    i18n: workspace.i18n
  })
}

async function loadWorkspaceConfig(path: string) {
  const bff = inject(WorkspaceConfigBffService)
  const router = inject(Router)
  await inject(AppStateService).isAuthenticated$.isInitialized
  return firstValueFrom(
    bff.loadWorkspaceConfig({ path }).pipe(
      retry({ delay: 500, count: 3 }),
      catchError((error) => initializationErrorHandler(error, router))
    )
  )
}

function loadRequiredPreloaders({ routes, components }: LoadWorkspaceConfigResponse, router: Router) {
  return firstValueFrom(
    defer(() => loadPreloadersForWorkspace(routes, components)).pipe(
      map(() => true),
      retry({ delay: 500, count: 3 }),
      catchError((error) => initializationErrorHandler(error, router))
    )
  )
}

export async function workspaceConfigInitializer(
  onRoutesReady: () => Promise<void>,
  applyTheme: (theme: Theme) => Promise<void>
) {
  const { applicationPath } = getLocation()
  if (applicationPath.startsWith(`/${internalShellRoute}/`)) return

  const router = inject(Router)
  const appState = inject(AppStateService)
  const routesService = inject(RoutesService)
  const remoteComponents = inject(RemoteComponentsService)
  const parameters = inject(ParametersService)
  const config = await loadWorkspaceConfig(applicationPath)
  if (!config) return

  const { routes, components, slots, theme } = config
  if (!(await loadRequiredPreloaders(config, router))) return

  const properties = JSON.parse(theme.properties) as Record<string, Record<string, string>>
  await Promise.all([
    publishCurrentWorkspace(appState, config),
    routesService.init(routes).then(onRoutesReady),
    applyTheme({ ...theme, properties }),
    remoteComponents.remoteComponents$.publish({ components, slots: mapSlots(slots) })
  ])
  parameters.initialize()
}
