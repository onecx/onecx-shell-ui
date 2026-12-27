import { loadRemote } from '@module-federation/enhanced/runtime'

import { Technologies } from 'src/app/shared/generated'
import { WebcomponentLoaderModule } from '../web-component-loader/webcomponent-loader.module'
import { createBffRoute, RoutesHarness, setupRoutesService } from './routes.service.harness'
import type { MockedFunction } from 'vitest'

vi.mock('@module-federation/enhanced/runtime', () => ({
  loadRemote: vi.fn(),
  registerRemotes: vi.fn()
}))

vi.mock('@onecx/angular-utils/style', () => ({
  updateStylesForMfeChange: vi.fn(() => Promise.resolve())
}))

describe('RoutesService remote module loading', () => {
  const loadRemoteMock = loadRemote as MockedFunction<typeof loadRemote>
  const remoteModule = { moduleName: 'MockWelcomeModule' }
  const angularRoute = createBffRoute({ technology: Technologies.Angular })
  let harness: RoutesHarness

  beforeEach(async () => {
    loadRemoteMock.mockReset().mockResolvedValue({ OneCXWelcomeModule: remoteModule })
    harness = await setupRoutesService()
  })

  it('given an angular application, when loaded, then its exposed remote module is returned', async () => {
    await harness.service.init([angularRoute])

    await expect(harness.load('admin/welcome')).resolves.toBe(remoteModule)

    expect(loadRemoteMock).toHaveBeenCalledWith('onecx-welcome|onecx-welcome-ui/OneCXWelcomeModule')
    expect(harness.appState.currentMfe$.getValue()?.remoteBaseUrl).toBe(angularRoute.url)
  })

  it('given an exposed module without ./ prefix, when loaded, then that remote module is returned', async () => {
    await harness.service.init([
      createBffRoute({ technology: Technologies.Angular, exposedModule: 'OneCXWelcomeModule' })
    ])

    await expect(harness.load('admin/welcome')).resolves.toBe(remoteModule)
  })

  it('given a web component module application, when loaded, then the web component loader is returned', async () => {
    await harness.service.init([createBffRoute()])

    await expect(harness.load('admin/welcome')).resolves.toBe(WebcomponentLoaderModule)
  })

  it('given a web component script application, when loaded, then it is requested by its remote name', async () => {
    await harness.service.init([
      createBffRoute({ technology: Technologies.WebComponentScript, remoteName: 'script-remote' })
    ])

    await expect(harness.load('admin/welcome')).resolves.toBe(WebcomponentLoaderModule)

    expect(loadRemoteMock).toHaveBeenCalledWith('script-remote/OneCXWelcomeModule')
  })

  it('given a loadable application, when loaded, then global loading ends and content stays hidden', async () => {
    await harness.service.init([angularRoute])

    await harness.load('admin/welcome')

    expect(harness.appState.globalLoading$.getValue()).toBe(false)
    expect(harness.service.showContent$.getValue()).toBe(false)
  })

  it('given a failing remote, when loaded, then the error is reported and rethrown', async () => {
    const navigate = vi.spyOn(harness.router, 'navigate').mockResolvedValue(true)
    window.history.pushState({}, '', '/failing-app')
    loadRemoteMock.mockRejectedValue(new Error('boom'))
    await harness.service.init([angularRoute])

    await expect(harness.load('admin/welcome')).rejects.toThrow('boom')

    expect(harness.portalMessageService.error).toHaveBeenCalledWith({
      summaryKey: 'ERROR_MESSAGES.ON_REMOTE_LOAD_ERROR'
    })
    expect(navigate).toHaveBeenCalledWith(['remote-loading-error-page', { requestedApplicationPath: '/failing-app' }])
    expect(harness.appState.globalLoading$.getValue()).toBe(false)
  })
})
