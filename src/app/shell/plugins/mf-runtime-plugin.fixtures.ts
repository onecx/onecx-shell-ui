// Test fixtures of the mf-runtime-plugin specs.
import mfRuntimePlugin, { loadAllowedPackageGroupsForMFPlugin } from './mf-runtime-plugin'

export interface SharedRegistration {
  from?: string
  loaded?: boolean
  loading?: Promise<unknown>
  lib?: () => unknown
}

type ShareScope = Record<string, Record<string, SharedRegistration>>

interface PluginHooks {
  name: string
  beforeInit: (args: object) => unknown
  beforeLoadShare: (args: object) => unknown
  errorLoadShare: (args: object) => unknown
}

interface LoadRequestOptions {
  pkgName?: string
  scope?: ShareScope
  providedVersion?: string
  requiredVersion?: string | false
}

export function createPlugin(): PluginHooks {
  return mfRuntimePlugin() as unknown as PluginHooks
}

// The plugin keeps its state on `window` for the lifetime of the page; this starts a new page.
export function resetShareStore(): void {
  Reflect.deleteProperty(window, '__mfShareResolution__')
}

export function environmentResponse(allowedPackageGroups: unknown) {
  return { ok: true, json: () => Promise.resolve({ MF_PLUGIN_ALLOWED_PACKAGE_GROUPS: allowedPackageGroups }) }
}

export async function givenAllowedPackageGroups(allowedPackageGroups: unknown): Promise<void> {
  resetShareStore()
  const originalFetch = globalThis.fetch
  const response = environmentResponse(allowedPackageGroups) as unknown as Response
  globalThis.fetch = () => Promise.resolve(response)
  try {
    await loadAllowedPackageGroupsForMFPlugin()
  } finally {
    globalThis.fetch = originalFetch
  }
}

export function shareEntry(appName: string | undefined, requiredVersion?: string) {
  return { from: appName, shareConfig: { requiredVersion } }
}

// Initializes `app2` with the given packages and their declared requiredVersion.
export function givenInitializedApp(requiredVersions: Record<string, string | undefined>): PluginHooks {
  const plugin = createPlugin()
  const shareInfo = Object.fromEntries(
    Object.entries(requiredVersions).map(([pkgName, version]) => [pkgName, shareEntry('app2', version)])
  )
  plugin.beforeInit({ userOptions: { name: 'app2' }, shareInfo })
  return plugin
}

export function givenFooAndBarApp(): PluginHooks {
  return givenInitializedApp({ '@onecx/foo': '^1.0.0', '@onecx/bar': '^1.0.0' })
}

// A share scope in which `app1` has loaded every given version of every given package.
export function loadedScope(versions: string[], pkgNames = ['@onecx/foo', '@onecx/bar']): ShareScope {
  const registrations = () => Object.fromEntries(versions.map((version) => [version, { from: 'app1', loaded: true }]))
  return Object.fromEntries(pkgNames.map((pkgName) => [pkgName, registrations()]))
}

// The arguments Module Federation passes to `beforeLoadShare` when `app2` loads a package.
export function loadRequest(options: LoadRequestOptions = {}) {
  const { pkgName = '@onecx/foo', scope = {}, providedVersion = '1.0.0', requiredVersion = '^1.0.0' } = options
  return {
    pkgName,
    origin: { name: 'app2', options: { name: 'app2' }, shareScopeMap: { default: scope } },
    shareInfo: { scope: ['default'], shareConfig: { requiredVersion }, version: providedVersion }
  }
}

export function alignedVersion(plugin: PluginHooks, options: LoadRequestOptions): string | false {
  const args = loadRequest(options)
  plugin.beforeLoadShare(args)
  return args.shareInfo.shareConfig.requiredVersion
}
