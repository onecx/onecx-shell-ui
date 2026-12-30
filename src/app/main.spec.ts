import { registerGlobalPlugins } from '@module-federation/enhanced/runtime'

import { loadAllowedPackageGroupsForMFPlugin } from './shell/plugins/mf-runtime-plugin'

const plugin = { name: 'shell-plugin' }
const events: string[] = []

vi.mock('@module-federation/enhanced/runtime', () => ({ registerGlobalPlugins: vi.fn() }))
vi.mock('./shell/plugins/mf-runtime-plugin', () => ({
  default: () => plugin,
  loadAllowedPackageGroupsForMFPlugin: vi.fn()
}))

async function startShell() {
  await import('../main')
  await vi.dynamicImportSettled()
}

describe('shell entry point', () => {
  beforeEach(() => {
    vi.resetModules()
    events.length = 0
    // Registered for every test, because the factory runs only once per registration.
    vi.doMock('../bootstrap', () => {
      events.push('app started')
      return {}
    })
    vi.mocked(loadAllowedPackageGroupsForMFPlugin).mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.resetAllMocks()
    vi.restoreAllMocks()
    Reflect.deleteProperty(window, 'onecxPreloaders')
    Reflect.deleteProperty(window, 'onecxFederationInstance')
  })

  it('given the shell, when started, then microfrontends find its federation instance and the preloader registry', async () => {
    await startShell()

    expect(window).toMatchObject({ onecxFederationInstance: __FEDERATION__.__INSTANCES__[0], onecxPreloaders: {} })
  })

  it('given an existing preloader registry, when started, then its entries are kept', async () => {
    window.onecxPreloaders = { 'angular-18': true }

    await startShell()

    expect(window.onecxPreloaders).toEqual({ 'angular-18': true })
  })

  it('given the allowed package groups, when loaded, then the plugin is registered once the groups are', async () => {
    vi.mocked(loadAllowedPackageGroupsForMFPlugin).mockImplementation(async () => void events.push('groups loaded'))
    vi.mocked(registerGlobalPlugins).mockImplementation((plugins) => void events.push(plugins[0].name))

    await startShell()

    expect(events.slice(0, 2)).toEqual(['groups loaded', 'shell-plugin'])
  })

  it('given the shell, when started, then the app is loaded', async () => {
    await startShell()

    await vi.waitFor(() => expect(events).toEqual(['app started']))
  })

  it('given an app that cannot be loaded, when started, then the error is logged', async () => {
    const error = new Error('no app')
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.doMock('../bootstrap', () => Promise.reject(error))

    await startShell()

    await vi.waitFor(() => expect(log).toHaveBeenCalledWith(expect.objectContaining({ cause: error })))
  })

  it('given a failing start, when started, then the error is logged and the app does not start', async () => {
    const error = new Error('no groups')
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.mocked(loadAllowedPackageGroupsForMFPlugin).mockRejectedValue(error)

    await startShell()

    expect(log).toHaveBeenCalledWith(error)
    expect(events).toEqual([])
  })
})
