import { TestBed } from '@angular/core/testing'
import { of, throwError } from 'rxjs'

import {
  AppStateServiceMock,
  provideAppStateServiceMock,
  provideRemoteComponentsServiceMock,
  RemoteComponentsServiceMock
} from '@onecx/angular-integration-interface/mocks'
import {
  ParametersTopic,
  ParametersTopicPayload,
  RemoteComponent,
  Route,
  Workspace
} from '@onecx/integration-interface'

import { GetParametersResponse, Parameter, ParameterBffService } from 'src/app/shared/generated'
import { ParametersService } from './parameters.service'
import type { MockInstance } from 'vitest'

const CACHE_KEY = 'onecx-parameters-cache'
const NOW = new Date('2026-01-01T12:00:00Z').getTime()
const HOUR = 3600 * 1000

const app = (productName: string, appId: string) => ({ productName, appId })

const entry = (
  appId: string,
  expirationDate = NOW + HOUR,
  parameters: Record<string, string | number | boolean> = { old: 'value' }
) => ({
  ...app('product1', appId),
  parameters,
  expirationDate
})

const param = (name: string, value: string | boolean | number) =>
  ({ name, value, applicationId: 'appId1', productName: 'product1' }) as Parameter

const storeCache = (...parameters: ReturnType<typeof entry>[]) =>
  localStorage.setItem(CACHE_KEY, JSON.stringify({ parameters }))

describe('ParametersService', () => {
  const getParameters = vi.fn()
  let published: ParametersTopicPayload[]
  let destroyTopic: MockInstance

  const answer = (products: GetParametersResponse['products']) => getParameters.mockReturnValue(of({ products }))

  const initialize = async (routes?: Partial<Route>[], components?: Partial<RemoteComponent>[]) => {
    const workspaceState: AppStateServiceMock = TestBed.inject(AppStateServiceMock)
    const remoteState: RemoteComponentsServiceMock = TestBed.inject(RemoteComponentsServiceMock)
    await workspaceState.currentWorkspace$.publish({ routes } as Workspace)
    await remoteState.remoteComponents$.publish({ components: components as RemoteComponent[], slots: [] })
    TestBed.inject(ParametersService).initialize()
    await vi.advanceTimersByTimeAsync(0)
    return published[0]
  }

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW })
    localStorage.clear()
    published = []
    vi.spyOn(ParametersTopic.prototype, 'publish').mockImplementation(async (payload) => {
      published.push(payload)
    })
    destroyTopic = vi.spyOn(ParametersTopic.prototype, 'destroy')
    getParameters.mockReset()
    answer({})
    TestBed.configureTestingModule({
      providers: [
        ParametersService,
        provideAppStateServiceMock(),
        provideRemoteComponentsServiceMock(),
        { provide: ParameterBffService, useValue: { getParameters } }
      ]
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('given a service, when it is destroyed, then the parameters topic is destroyed', () => {
    TestBed.inject(ParametersService).ngOnDestroy()

    expect(destroyTopic).toHaveBeenCalled()
  })

  it('given the backend fails, when initialized, then the error is logged and nothing is rejected', async () => {
    const error = new Error('init failed')
    getParameters.mockReturnValue(throwError(() => error))
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    await initialize([app('product1', 'appId1')], [])

    expect(log).toHaveBeenCalledWith('Unable to load the parameters', error)
  })

  it('given the backend fails, when initialized, then subscribers are answered without parameters', async () => {
    getParameters.mockReturnValue(throwError(() => new Error('init failed')))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    const payload = await initialize([app('product1', 'appId1')], [])

    expect(payload).toEqual({ parameters: [] })
    expect(localStorage.getItem(CACHE_KEY)).toBeNull()
  })

  it('given no apps in the workspace, when initialized, then the backend is not called', async () => {
    storeCache(entry('appId1'))

    const payload = await initialize([], [])

    expect(getParameters).not.toHaveBeenCalled()
    expect(payload).toEqual({ parameters: [entry('appId1')] })
  })

  it('given uncached routes and remote components, when initialized, then they are requested by product', async () => {
    await initialize([app('product1', 'route1'), app('product2', 'route2')], [app('product1', 'component1')])

    expect(getParameters).toHaveBeenCalledWith({
      products: { product1: ['route1', 'component1'], product2: ['route2'] }
    })
  })

  it('given an app used as route and remote component, when initialized, then it is requested once', async () => {
    await initialize([app('product1', 'appId1')], [app('product1', 'appId1')])

    expect(getParameters).toHaveBeenCalledWith({ products: { product1: ['appId1'] } })
  })

  it('given valid and expired cache entries, when initialized, then only the expired app is requested', async () => {
    storeCache(entry('valid'), entry('expired', NOW))

    await initialize([app('product1', 'valid'), app('product1', 'expired')], [])

    expect(getParameters).toHaveBeenCalledWith({ products: { product1: ['expired'] } })
  })

  it('given the backend returns parameters, when initialized, then they are published for one hour', async () => {
    answer({
      product1: {
        appId1: [param('text', 'a'), param('flag', true), param('count', 42)]
      }
    })

    const payload = await initialize([app('product1', 'appId1')], [])

    expect(payload.parameters).toEqual([
      { ...app('product1', 'appId1'), parameters: { text: 'a', flag: true, count: 42 }, expirationDate: NOW + HOUR }
    ])
  })

  it('given several apps of several products, when initialized, then every app is published', async () => {
    answer({ product1: { app1: [param('a', 'x')], app2: [] }, product2: { app3: [param('b', 1)] } })

    const payload = await initialize([app('product1', 'app1'), app('product1', 'app2'), app('product2', 'app3')], [])

    expect(payload.parameters).toEqual([
      entry('app1', NOW + HOUR, { a: 'x' }),
      entry('app2', NOW + HOUR, {}),
      { ...app('product2', 'app3'), parameters: { b: 1 }, expirationDate: NOW + HOUR }
    ])
  })

  it('given an app without parameters, when initialized, then an empty entry is published', async () => {
    answer({ product1: { appId1: [] } })

    const payload = await initialize([app('product1', 'appId1')], [])

    expect(payload.parameters).toEqual([entry('appId1', NOW + HOUR, {})])
  })

  it('given an expired entry, when new parameters arrive, then it is replaced and other entries are kept', async () => {
    storeCache(entry('valid'), entry('expired', NOW), entry('unused'))
    answer({ product1: { expired: [param('new', 'x')] } })

    const payload = await initialize([app('product1', 'valid'), app('product1', 'expired')], [])

    expect(payload.parameters).toEqual([entry('valid'), entry('expired', NOW + HOUR, { new: 'x' }), entry('unused')])
  })

  it('given the backend returns parameters, when initialized, then they are persisted', async () => {
    answer({ product1: { appId1: [] } })

    await initialize([app('product1', 'appId1')], [])

    expect(JSON.parse(localStorage.getItem(CACHE_KEY) ?? '')).toEqual({
      parameters: [entry('appId1', NOW + HOUR, {})]
    })
  })

  it('given a corrupted cache, when initialized, then the problem is logged and nothing cached is published', async () => {
    localStorage.setItem(CACHE_KEY, 'invalid json [')
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    const payload = await initialize([], [])

    expect(log).toHaveBeenCalledWith('Failed to parse cache from localStorage')
    expect(payload).toEqual({ parameters: [] })
  })

  it('given a cache with a wrong structure, when initialized, then no parameters are published', async () => {
    localStorage.setItem(CACHE_KEY, '{ "parameters2": "invalid" }')

    const payload = await initialize([], [])

    expect(payload.parameters).toEqual([])
  })

  it('given no cache yet, when initialized, then no parameters are published and no problem is logged', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    const payload = await initialize([], [])

    expect(payload).toEqual({ parameters: [] })
    expect(log).not.toHaveBeenCalled()
  })

  it('given the same app id in two products and only one with a valid cache entry, when initialized, then the other product is requested', async () => {
    storeCache(entry('shared'), { ...entry('shared', NOW), productName: 'product2' })

    await initialize([app('product1', 'shared'), app('product2', 'shared')], [])

    expect(getParameters).toHaveBeenCalledWith({ products: { product2: ['shared'] } })
  })

  it('given the same app id in two products, when parameters arrive for the second, then the first entry is kept', async () => {
    storeCache(entry('shared'), { ...entry('shared', NOW), productName: 'product2' })
    answer({ product2: { shared: [param('new', 'x')] } })

    const payload = await initialize([app('product1', 'shared'), app('product2', 'shared')], [])

    expect(payload.parameters).toEqual([
      entry('shared'),
      { ...app('product2', 'shared'), parameters: { new: 'x' }, expirationDate: NOW + HOUR }
    ])
  })

  it('given several routes without product and app, when initialized, then they are requested once as unnamed app', async () => {
    await initialize([{}, {}], [])

    expect(getParameters).toHaveBeenCalledWith({ products: { '': [''] } })
  })

  it('given a valid cache entry without product and app, when a route without them is initialized, then nothing is requested', async () => {
    storeCache({ ...entry(''), productName: '' })

    await initialize([{}], [])

    expect(getParameters).not.toHaveBeenCalled()
  })

  it('given no routes and no remote components, when initialized, then the backend is not called', async () => {
    const payload = await initialize(undefined, undefined)

    expect(getParameters).not.toHaveBeenCalled()
    expect(payload).toEqual({ parameters: [] })
  })

  it('given a route without product and app, when initialized, then parameters are still published', async () => {
    const payload = await initialize([{}], [])

    expect(payload).toEqual({ parameters: [] })
  })
})
