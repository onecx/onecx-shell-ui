import { registerGlobalPlugins } from '@module-federation/enhanced/runtime'

import { loadAllowedPackageGroupsForMFPlugin } from './shell/plugins/mf-runtime-plugin'
import { ensurePreloaderModuleLoaded, loadPreloaderModule, Preloader } from './shell/utils/preloader.utils'

const plugin = { name: 'shell-plugin' }
const events: string[] = []

vi.mock('@module-federation/enhanced/runtime', () => ({ registerGlobalPlugins: vi.fn() }))
vi.mock('./shell/plugins/mf-runtime-plugin', () => ({
  default: () => plugin,
  loadAllowedPackageGroupsForMFPlugin: vi.fn()
}))
vi.mock('./shell/utils/preloader.utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./shell/utils/preloader.utils')>()),
  loadPreloaderModule: vi.fn(),
  ensurePreloaderModuleLoaded: vi.fn()
}))

const preloaderNames = [18, 19, 20, 21, 22]
  .map((version) => `angular-${version}-preloader`)
  .concat('react-19-preloader')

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
    vi.mocked(loadPreloaderModule).mockResolvedValue(undefined)
    vi.mocked(ensurePreloaderModuleLoaded).mockResolvedValue(true)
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

  it('given the allowed package groups, when loaded, then the plugin is registered before any preloader loads', async () => {
    vi.mocked(loadAllowedPackageGroupsForMFPlugin).mockImplementation(async () => void events.push('groups loaded'))
    vi.mocked(registerGlobalPlugins).mockImplementation((plugins) => void events.push(plugins[0].name))
    vi.mocked(loadPreloaderModule).mockImplementation(async () => void events.push('preloader requested'))

    await startShell()

    expect(events.slice(0, 3)).toEqual(['groups loaded', 'shell-plugin', 'preloader requested'])
  })

  it('given all supported frameworks, when started, then the preloader of each is loaded and awaited', async () => {
    const requested: string[] = []
    const awaited: string[] = []
    vi.mocked(loadPreloaderModule).mockImplementation(async ({ name }: Preloader) => void requested.push(name))
    vi.mocked(ensurePreloaderModuleLoaded).mockImplementation(async ({ name }: Preloader) => awaited.push(name))

    await startShell()

    expect([requested, awaited]).toEqual([preloaderNames, preloaderNames])
  })

  it('given a preloader that is not ready, when it gets ready, then the app starts only then', async () => {
    let markReady: (ready: boolean) => void = () => undefined
    const ready = new Promise<boolean>((resolve) => (markReady = resolve))
    vi.mocked(ensurePreloaderModuleLoaded).mockReturnValue(ready)
    await startShell()
    const before = [...events]

    markReady(true)
    await vi.waitFor(() => expect(events).toEqual(['app started']))

    expect(before).toEqual([])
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
