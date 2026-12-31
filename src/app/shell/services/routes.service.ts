import { inject, Injectable } from '@angular/core'
import { Location } from '@angular/common'
import {
  Event,
  NavigationCancel,
  NavigationCancellationCode,
  NavigationEnd,
  NavigationError,
  NavigationSkipped,
  Route,
  Router
} from '@angular/router'
import { BehaviorSubject, filter, firstValueFrom, map } from 'rxjs'
import { loadRemote, registerRemotes } from '@module-federation/enhanced/runtime'

import { getLocation } from '@onecx/accelerator'
import {
  AppStateService,
  CONFIG_KEY,
  ConfigurationService,
  PortalMessageService
} from '@onecx/angular-integration-interface'
import { PermissionsTopic } from '@onecx/integration-interface'

import { appRoutes, MFE_ROUTE_DATA_KEY } from 'src/app/app.routes'
import { Route as BffGeneratedRoute, PathMatch, PermissionBffService, Technologies } from 'src/app/shared/generated'

import { WebcomponentLoaderModule } from '../web-component-loader/webcomponent-loader.module'
import { updateStylesForMfeChange } from '@onecx/angular-utils/style'
import { HttpClient } from '@angular/common/http'
import { PermissionsCacheService } from './permissions-cache.service'
import { toLoadRemoteEntryOptions } from '@onecx/angular-utils'

export const DEFAULT_CATCH_ALL_ROUTE: Route = {
  path: '**',
  loadChildren: () => import('src/app/not-found/not-found.module').then((m) => m.NotFoundModule),
  title: 'PAGE_TITLES.NOT_FOUND'
}

const NAVIGATION_END_EVENTS = [NavigationEnd, NavigationSkipped, NavigationCancel, NavigationError]
// After these cancellations another navigation is running, whose application must not be rendered too early
const FOLLOW_UP_CODES = new Set<NavigationCancellationCode | undefined>([
  NavigationCancellationCode.SupersededByNewNavigation,
  NavigationCancellationCode.Redirect
])

const isLastNavigationEvent = (event: Event) => {
  if (event instanceof NavigationCancel && FOLLOW_UP_CODES.has(event.code)) return false
  return NAVIGATION_END_EVENTS.some((endEvent) => event instanceof endEvent)
}

type WorkspaceRoute = Route & { path: string }

const longestPathFirst = (a: WorkspaceRoute, b: WorkspaceRoute) => b.path.length - a.path.length

@Injectable({ providedIn: 'root' })
export class RoutesService {
  private readonly permissionsTopic$ = new PermissionsTopic()
  private isFirstLoad = true
  showContent$ = new BehaviorSubject<boolean>(true)

  private readonly router: Router = inject(Router)
  private readonly appStateService: AppStateService = inject(AppStateService)
  private readonly portalMessageService: PortalMessageService = inject(PortalMessageService)
  private readonly configurationService: ConfigurationService = inject(ConfigurationService)
  private readonly permissionsCacheService: PermissionsCacheService = inject(PermissionsCacheService)
  private readonly permissionsService: PermissionBffService = inject(PermissionBffService)
  private readonly httpClient: HttpClient = inject(HttpClient)

  constructor() {
    this.router.events
      .pipe(
        filter(isLastNavigationEvent),
        map(() => true)
      )
      .subscribe(this.showContent$)
  }

  async init(routes: BffGeneratedRoute[]): Promise<void> {
    const generatedRoutes: Route[] = await this.createWorkspaceRoutes(routes)
    if (!(await this.containsRouteForWorkspace(generatedRoutes))) {
      console.log('🧭 Adding fallback route')
      generatedRoutes.push(await this.createFallbackRoute())
    }
    this.router.resetConfig([...appRoutes, ...generatedRoutes, DEFAULT_CATCH_ALL_ROUTE])
    console.log('🧭 Adding Workspace routes:\n' + this.listRoutes(routes))
  }

  private listRoutes(routes: BffGeneratedRoute[]): string {
    return routes.map((lr) => `\t${lr.url} -> ${JSON.stringify(lr.baseUrl)}`).join('\n')
  }

  /** The router takes the first match, so a path has to precede every path that is its prefix. */
  private async createWorkspaceRoutes(routes: BffGeneratedRoute[]): Promise<WorkspaceRoute[]> {
    const generatedRoutes = await Promise.all(routes.map((r) => this.convertToRoute(r)))
    return generatedRoutes.sort(longestPathFirst)
  }

  private async convertToRoute(r: BffGeneratedRoute): Promise<WorkspaceRoute> {
    return {
      path: await this.toRouteUrl(r.baseUrl),
      data: {
        module: r.exposedModule,
        breadcrumb: r.displayName || r.productName,
        [MFE_ROUTE_DATA_KEY]: true
      },
      pathMatch: r.pathMatch ?? (r.baseUrl.endsWith('$') ? 'full' : 'prefix'),
      loadChildren: async () => await this.loadChildren(r, r.baseUrl),
      canActivateChild: [() => this.updateAppEnvironment(r, r.baseUrl)],
      title: r.displayName
    }
  }

  private async loadChildren(r: BffGeneratedRoute, joinedBaseUrl: string) {
    this.showContent$.next(false)
    await this.appStateService.globalLoading$.publish(true)
    console.log(`➡ Load remote module ${r.exposedModule}`)
    try {
      try {
        await this.updateAppEnvironment(r, joinedBaseUrl)
        const remoteEntryOptions = await toLoadRemoteEntryOptions(r)
        registerRemotes([remoteEntryOptions])
        const exposedModule = r.exposedModule.startsWith('./') ? r.exposedModule.slice(2) : r.exposedModule
        const m = await loadRemote<any>(remoteEntryOptions.name + '/' + exposedModule)

        console.log(`Load remote module ${exposedModule} finished.`)

        if (r.technology === Technologies.Angular) {
          return m[exposedModule]
        } else {
          return WebcomponentLoaderModule
        }
      } catch (err) {
        return this.onRemoteLoadError(err)
      }
    } finally {
      await this.appStateService.globalLoading$.publish(false)
    }
  }

  private async updateAppEnvironment(r: BffGeneratedRoute, joinedBaseUrl: string): Promise<boolean> {
    const [isActivated] = await Promise.all([
      this.updateAppState(r, joinedBaseUrl),
      this.updateAppStyles(r).catch((err) => console.error(err))
    ])
    return isActivated
  }

  private async updateAppState(r: BffGeneratedRoute, joinedBaseUrl: string): Promise<boolean> {
    const currentGlobalLoading = await firstValueFrom(this.appStateService.globalLoading$.asObservable())
    let currentMfeInfo: { remoteBaseUrl?: string } | undefined
    if (!this.isFirstLoad) {
      currentMfeInfo = await firstValueFrom(this.appStateService.currentMfe$.asObservable())
    }

    if (this.isFirstLoad || currentMfeInfo?.remoteBaseUrl !== r.url) {
      this.isFirstLoad = false
      if (!currentGlobalLoading) {
        this.showContent$.next(false)
        await this.appStateService.globalLoading$.publish(true)
      }

      await Promise.all([this.updateMfeInfo(r, joinedBaseUrl), this.updatePermissions(r)])

      if (!currentGlobalLoading) {
        await this.appStateService.globalLoading$.publish(false)
      }
    }
    return true
  }

  private async updateAppStyles(r: BffGeneratedRoute) {
    await updateStylesForMfeChange(r.productName, r.appId, this.httpClient, r.url)
  }

  private async updateMfeInfo(r: BffGeneratedRoute, joinedBaseUrl: string) {
    const mfeInfo = {
      baseHref: joinedBaseUrl,
      version: r.productVersion,
      mountPath: joinedBaseUrl,
      shellName: 'portal',
      remoteBaseUrl: r.url,
      displayName: r.displayName,
      appId: r.appId,
      productName: r.productName,
      remoteName: r.remoteName,
      elementName: r.elementName
    }
    return await this.appStateService.currentMfe$.publish(mfeInfo)
  }

  private async updatePermissions(r: BffGeneratedRoute) {
    const permissions = await firstValueFrom(
      this.permissionsCacheService.getPermissions(r.appId, r.productName, (appId, productName) =>
        this.permissionsService.getPermissions({ appId, productName }).pipe(map(({ permissions }) => permissions))
      )
    )
    await this.permissionsTopic$.publish(permissions)
  }

  private onRemoteLoadError(err: unknown) {
    console.log(`Failed to load remote module: ${err}`)
    this.portalMessageService.error({
      summaryKey: 'ERROR_MESSAGES.ON_REMOTE_LOAD_ERROR'
    })

    const routerParams = {
      requestedApplicationPath: this.requestedApplicationPath()
    }

    this.router.navigate(['remote-loading-error-page', routerParams])
    throw err
  }

  /** The address bar still holds the old URL while the router matches the routes of the new one. */
  private requestedApplicationPath(): string {
    const url = this.router.currentNavigation()?.extractedUrl
    return url ? this.router.serializeUrl(url) : getLocation().applicationPath
  }

  private async toRouteUrl(url: string) {
    const SHELL_BASE_HREF = await this.configurationService.getProperty(CONFIG_KEY.APP_BASE_HREF)
    if (SHELL_BASE_HREF && url.startsWith(SHELL_BASE_HREF)) {
      url = url.slice(SHELL_BASE_HREF.length)
    }

    if (url.startsWith('/')) {
      url = url.substring(1)
    }
    if (url.endsWith('$')) {
      url = url.substring(0, url.length - 1)
    }
    if (url.endsWith('/')) {
      url = url.substring(0, url.length - 1)
    }
    return url
  }

  private async containsRouteForWorkspace(generatedRoutes: Route[]): Promise<boolean> {
    const baseUrl = (await firstValueFrom(this.appStateService.currentWorkspace$.asObservable())).baseUrl
    const routeUrl = await this.toRouteUrl(baseUrl)
    return generatedRoutes.some((route) => route.path === routeUrl)
  }

  private async createFallbackRoute(): Promise<Route> {
    const currentWorkspace = await firstValueFrom(this.appStateService.currentWorkspace$.asObservable())
    const route = {
      path: await this.toRouteUrl(currentWorkspace.baseUrl),
      pathMatch: PathMatch.full
    }

    if (!currentWorkspace.homePage) {
      return {
        ...route,
        loadChildren: () => import('src/app/home/home.module').then((m) => m.HomeModule)
      }
    }
    return {
      ...route,
      redirectTo: await this.createHomePageUrl(currentWorkspace.baseUrl, currentWorkspace.homePage)
    }
  }

  private createHomePageUrl(baseUrl: string, homePage: string) {
    return this.toRouteUrl(Location.joinWithSlash(baseUrl, homePage))
  }
}
