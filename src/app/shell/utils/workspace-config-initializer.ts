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

interface LoadDependencies {
  bff: WorkspaceConfigBffService
  appState: AppStateService
  router: Router
}

async function loadWorkspaceConfig({ bff, appState, router }: LoadDependencies) {
  await appState.isAuthenticated$.isInitialized
  // Read after authentication, which removes its parameters from the URL
  const path = getLocation().applicationPath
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

/** Broken theme data must not stop the shell: it starts without theme variables. */
function parseThemeProperties(properties: string): Record<string, Record<string, string>> {
  try {
    return JSON.parse(properties) as Record<string, Record<string, string>>
  } catch (error) {
    console.error('Unable to parse the theme properties', error)
    return {}
  }
}

export async function workspaceConfigInitializer(
  onRoutesReady: () => Promise<void>,
  applyTheme: (theme: Theme) => Promise<void>
) {
  // Resolved before the route check, so that internal shell routes create these services too
  const bff = inject(WorkspaceConfigBffService)
  const routesService = inject(RoutesService)
  const appState = inject(AppStateService)
  const remoteComponents = inject(RemoteComponentsService)
  const parameters = inject(ParametersService)
  const router = inject(Router)

  if (getLocation().applicationPath.startsWith(`/${internalShellRoute}/`)) return

  const config = await loadWorkspaceConfig({ bff, appState, router })
  if (!config) return

  const { routes, components, slots, theme } = config
  if (!(await loadRequiredPreloaders(config, router))) return

  const properties = parseThemeProperties(theme.properties)
  await Promise.all([
    publishCurrentWorkspace(appState, config),
    routesService.init(routes).then(onRoutesReady),
    applyTheme({ ...theme, properties }),
    remoteComponents.remoteComponents$.publish({ components, slots: mapSlots(slots) })
  ])
  parameters.initialize()
}
