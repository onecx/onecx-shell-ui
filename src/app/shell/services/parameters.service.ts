import { inject, Injectable, OnDestroy } from '@angular/core'
import {
  ApplicationParameters,
  ParametersTopic,
  Parameters,
  RemoteComponent,
  Route
} from '@onecx/integration-interface'
import { AppStateService, RemoteComponentsService } from '@onecx/angular-integration-interface'
import { firstValueFrom } from 'rxjs'
import { GetParametersRequest, GetParametersResponse, Parameter, ParameterBffService } from 'src/app/shared/generated'

type Cache = { parameters: (ApplicationParameters & { expirationDate: number })[] }
type AppReference = { productName: string; appId: string }

@Injectable({ providedIn: 'root' })
export class ParametersService implements OnDestroy {
  private readonly appStateService = inject(AppStateService)
  private readonly remoteComponentsService = inject(RemoteComponentsService)
  private readonly parameterBffService = inject(ParameterBffService)
  private readonly cacheItemName = 'onecx-parameters-cache'
  private readonly cacheExpirationTimeMs = 3600 * 1000 // 1 hour
  private readonly parametersTopic = new ParametersTopic()

  initialize() {
    //Not awaited on purpose
    this.init().catch((err) => console.error('Unable to initialize the parameters', err))
  }

  ngOnDestroy() {
    this.parametersTopic.destroy()
  }

  private async init() {
    const cache: Cache = this.getCache(this.cacheItemName)
    const request: GetParametersRequest = await this.buildGetParametersRequest(
      cache,
      this.appStateService,
      this.remoteComponentsService
    )

    if (Object.keys(request.products).length !== 0) await this.loadParameters(request, cache)
    this.parametersTopic.publish(cache)
  }

  /** A failed request is only logged: subscribers are still answered with what is cached. */
  private async loadParameters(request: GetParametersRequest, cache: Cache) {
    try {
      const parameters = await firstValueFrom(this.parameterBffService.getParameters(request))
      this.updateCache(parameters, cache)
      localStorage.setItem(this.cacheItemName, JSON.stringify(cache))
    } catch (err) {
      console.error('Unable to load the parameters', err)
    }
  }

  private async buildGetParametersRequest(
    cache: Cache,
    appStateService: AppStateService,
    remoteComponentsService: RemoteComponentsService
  ) {
    const request: GetParametersRequest = { products: {} }

    const workspace = await firstValueFrom(appStateService.currentWorkspace$.asObservable())
    this.addToGetParametersRequest(cache, request, workspace.routes ?? [])

    const remoteComponents = await firstValueFrom(remoteComponentsService.remoteComponents$.asObservable())
    this.addToGetParametersRequest(cache, request, remoteComponents.components ?? [])
    return request
  }

  private updateCache(parameters: GetParametersResponse, cache: Cache) {
    Object.entries(parameters.products).forEach(([productName, apps]) => {
      Object.entries(apps).forEach(([appId, params]) => {
        this.updateCacheEntry(cache, { productName, appId }, params)
      })
    })
  }

  private updateCacheEntry(cache: Cache, { productName, appId }: AppReference, params: Parameter[]) {
    const convertedParams = params.reduce(
      (acc: Parameters, param: Parameter) => ({ ...acc, [param.name]: param.value }),
      {}
    )

    const expirationDate = new Date()
    expirationDate.setTime(expirationDate.getTime() + this.cacheExpirationTimeMs)

    const existingParameter = cache.parameters.find((item) => item.productName === productName && item.appId === appId)
    if (existingParameter) {
      existingParameter.parameters = convertedParams
      existingParameter.expirationDate = expirationDate.getTime()
    } else {
      cache.parameters.push({
        productName: productName,
        appId: appId,
        expirationDate: expirationDate.getTime(),
        parameters: convertedParams
      })
    }
  }

  private addToGetParametersRequest(cache: Cache, request: GetParametersRequest, items: (Route | RemoteComponent)[]) {
    items.forEach((item) => {
      if (!this.hasValidCache(cache, item.productName ?? '', item.appId ?? '')) {
        request.products[item.productName ?? ''] ??= []
        if (!request.products[item.productName ?? ''].includes(item.appId ?? '')) {
          request.products[item.productName ?? ''].push(item.appId ?? '')
        }
      }
    })
  }

  private getCache(cacheItemName: string): Cache {
    try {
      const cache = JSON.parse(localStorage.getItem(cacheItemName) ?? '{"parameters": []}')
      cache.parameters ??= []
      return cache
    } catch {
      console.error('Failed to parse cache from localStorage')
      return { parameters: [] }
    }
  }

  private hasValidCache(cache: Cache, productName: string, appId: string) {
    const cacheItem = cache.parameters.find((item) => item.productName === productName && item.appId === appId)
    if (cacheItem) {
      const now = new Date()
      const expirationDate = new Date(cacheItem.expirationDate)
      return now < expirationDate
    }
    return false
  }
}
