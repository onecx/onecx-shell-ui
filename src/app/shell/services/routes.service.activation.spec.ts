import { FakeTopic } from '@onecx/accelerator'
import { updateStylesForMfeChange } from '@onecx/angular-utils/style'
import { MfeInfo, PermissionsTopic } from '@onecx/integration-interface'
import { NEVER } from 'rxjs'

import { createBffRoute, RoutesHarness, setupRoutesService } from './routes.service.harness'
import type { Mock } from 'vitest'

vi.mock('@onecx/angular-utils/style', () => ({
  updateStylesForMfeChange: vi.fn()
}))

describe('RoutesService application activation', () => {
  const updateStyles = updateStylesForMfeChange as Mock
  const route = createBffRoute()
  const otherRoute = createBffRoute({
    appId: 'onecx-second-ui',
    productName: 'onecx-second',
    url: '/mfe/second/',
    baseUrl: '/admin/second/'
  })
  let harness: RoutesHarness

  const recordLoading = () => {
    const states: boolean[] = []
    harness.appState.globalLoading$.asObservable().subscribe((state) => states.push(state))
    return states
  }

  beforeEach(async () => {
    updateStyles.mockReset().mockResolvedValue(undefined)
    harness = await setupRoutesService()
    await harness.service.init([route, otherRoute])
  })

  afterEach(() => vi.restoreAllMocks())

  it('given a registered application, when activated, then it becomes the current application', async () => {
    await expect(harness.activate('admin/welcome')).resolves.toBe(true)

    expect(harness.appState.currentMfe$.getValue()).toEqual({
      baseHref: '/admin/welcome/',
      version: route.productVersion,
      mountPath: '/admin/welcome/',
      shellName: 'portal',
      remoteBaseUrl: route.url,
      displayName: route.displayName,
      appId: route.appId,
      productName: route.productName,
      remoteName: route.remoteName,
      elementName: route.elementName
    })
  })

  it('given a registered application, when activated, then its styles and permissions are requested', async () => {
    await harness.activate('admin/welcome')

    expect(updateStyles).toHaveBeenCalledWith(route.productName, route.appId, expect.anything(), route.url)
    expect(harness.permissionBffService.getPermissions).toHaveBeenCalledWith({
      appId: route.appId,
      productName: route.productName
    })
  })

  it('given an idle shell, when activated, then global loading is shown only during the activation', async () => {
    const states = recordLoading()

    await harness.activate('admin/welcome')

    expect(states).toEqual([false, true, false])
    expect(harness.service.showContent$.getValue()).toBe(false)
  })

  it('given a registered application, when activated, then its permissions are published', async () => {
    const publish = vi.spyOn(PermissionsTopic.prototype, 'publish').mockResolvedValue(undefined)

    await harness.activate('admin/welcome')

    expect(publish).toHaveBeenCalledWith(['P_READ'])
  })

  it('given no reported current application yet, when activated first, then it does not wait for one', async () => {
    vi.spyOn(harness.appState.currentMfe$, 'asObservable').mockReturnValue(NEVER)

    await expect(harness.activate('admin/welcome')).resolves.toBe(true)
  })

  it('given a globally loading shell, when activated, then the loading state stays untouched', async () => {
    await harness.appState.globalLoading$.publish(true)
    const states = recordLoading()

    await harness.activate('admin/welcome')

    expect(states).toEqual([true])
    expect(harness.service.showContent$.getValue()).toBe(true)
  })

  it('given the current application, when activated again, then its state is not updated again', async () => {
    await harness.activate('admin/welcome')

    await harness.activate('admin/welcome')

    expect(harness.permissionsCacheService.getPermissions).toHaveBeenCalledTimes(1)
  })

  it('given another current application, when activated, then the state is updated for the new one', async () => {
    await harness.activate('admin/welcome')

    await harness.activate('admin/second')

    expect(harness.permissionBffService.getPermissions).toHaveBeenLastCalledWith({
      appId: otherRoute.appId,
      productName: otherRoute.productName
    })
    expect(harness.appState.currentMfe$.getValue()?.remoteBaseUrl).toBe(otherRoute.url)
  })

  it('given no current application after a first activation, when activated, then it becomes current again', async () => {
    await harness.activate('admin/welcome')
    const currentMfe$: FakeTopic<MfeInfo | undefined> = harness.appState.currentMfe$
    await currentMfe$.publish(undefined)

    await expect(harness.activate('admin/welcome')).resolves.toBe(true)

    expect(harness.appState.currentMfe$.getValue()?.remoteBaseUrl).toBe(route.url)
  })

  it('given failing styles, when activated, then the error is logged and the activation succeeds', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const styleError = new Error('style boom')
    updateStyles.mockRejectedValue(styleError)

    await expect(harness.activate('admin/welcome')).resolves.toBe(true)

    expect(consoleError).toHaveBeenCalledWith(styleError)
    expect(harness.appState.currentMfe$.getValue()?.remoteBaseUrl).toBe(route.url)
    consoleError.mockRestore()
  })

  it('given styles that are still loading, when activated, then the activation waits for them', async () => {
    let finishStyles!: () => void
    updateStyles.mockReturnValue(new Promise<void>((resolve) => (finishStyles = resolve)))
    const completed = vi.fn()

    const activation = harness.activate('admin/welcome').then(completed)
    await vi.waitFor(() => expect(harness.appState.currentMfe$.getValue()?.remoteBaseUrl).toBe(route.url))
    await new Promise((resolve) => setTimeout(resolve))

    expect(completed).not.toHaveBeenCalled()
    finishStyles()
    await activation
    expect(completed).toHaveBeenCalledWith(true)
  })

  it('given styles that never load, when activated, then a timeout is logged and the activation succeeds', async () => {
    vi.useFakeTimers()
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    updateStyles.mockReturnValue(new Promise<void>(() => undefined))

    const activation = harness.activate('admin/welcome')
    await vi.advanceTimersByTimeAsync(5000)

    await expect(activation).resolves.toBe(true)
    expect(consoleError).toHaveBeenCalledWith(new Error(`The styles of ${route.appId} did not load within 5000 ms`))
    vi.useRealTimers()
  })
})
