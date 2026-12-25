export interface SectionAppData {
  requiredVersion: string
  packages: string[]
  packageMapping?: Record<string, string>
}

export interface SectionData {
  apps: Record<string, SectionAppData>
}

export interface ResolvedSection {
  candidateApp: string
  versions: Record<string, string>
}

/**
 * Global, in-memory coordination store for this plugin, attached to `window.__mfShareResolution__`.
 * It survives across every hook invocation (and every app) for the lifetime of the page, which is
 * what lets `beforeInit` build up section knowledge that `beforeLoadShare` can later reuse instead
 * of recomputing it for every package in the same section.
 *
 * Only this plugin reads and writes this store. It lives on `window` (rather than a module-level
 * variable) because Module Federation may create more than one plugin instance for the same page.
 *
 * Shape:
 * - `sections[section].apps[appName]`: bookkeeping recorded in `beforeInit` - which packages
 *   `appName` shares under `section`, and the requiredVersion declared for them.
 * - `resolved[appName][section]`: cached output of `resolveBestCandidate` for `appName`/`section`:
 *     - a `ResolvedSection` - the chosen candidate app and the exact version to use per package.
 *     - key absent - not resolved yet (no candidate exists, or alignment was deliberately skipped
 *       because this app's own version is already higher than the best candidate); the next
 *       `beforeLoadShare` call for this app/section may retry.
 * - `allowedPackageGroups`: cached runtime allowlist, loaded once via
 *   `loadAllowedPackageGroupsForMFPlugin`.
 */
export interface ShareResolutionStore {
  sections: Record<string, SectionData>
  resolved: Record<string, Record<string, ResolvedSection>>
  allowedPackageGroups?: string[]
}

// Returns the shared window-level store, initializing it on first access.
export function getStore(): ShareResolutionStore {
  const w = window as any
  w.__mfShareResolution__ ??= { sections: {}, resolved: {} }
  return w.__mfShareResolution__ as ShareResolutionStore
}

// Group packages by npm scope / first path segment: "@angular/core" -> "@angular", "primeng/base" -> "primeng"
export function getSection(pkgName: string): string {
  return pkgName.split('/')[0]
}

// Splits a comma/whitespace separated list like "@onecx, primeng" into ["@onecx", "primeng"].
export function parseAllowedPackageGroups(rawValue: unknown): string[] {
  return (typeof rawValue === 'string' ? rawValue : '')
    .split(/[\s,]+/)
    .map((group) => group.trim())
    .filter(Boolean)
}

/**
 * Loads the `MF_PLUGIN_ALLOWED_PACKAGE_GROUPS` runtime setting from `assets/env.json` once, and
 * caches it on the shared store. Must be awaited before `mfRuntimePlugin()` is registered, since
 * the hooks read the cached value synchronously.
 */
export async function loadAllowedPackageGroupsForMFPlugin(): Promise<void> {
  const store = getStore()
  if (store.allowedPackageGroups) {
    // Already attempted earlier this page load (successfully or not). `assets/env.json` cannot
    // change without a page reload, so skip the extra network request instead of re-fetching.
    console.debug('[MF][VersionResolver] Allowed package groups already loaded; skipping reload.')
    return
  }

  try {
    const response = await fetch(new URL('assets/env.json', document.baseURI))
    if (!response.ok) throw new Error(`Failed to load runtime environment: ${response.status}`)

    const env = (await response.json()) as Record<string, unknown>
    store.allowedPackageGroups = parseAllowedPackageGroups(env['MF_PLUGIN_ALLOWED_PACKAGE_GROUPS'])
  } catch (err) {
    console.warn(
      '[MF][VersionResolver] Could not load allowed package groups from runtime config; no packages will be processed by this plugin until the page is reloaded.',
      err
    )
    store.allowedPackageGroups = []
  }
}

// Picks the package name from whichever hook argument shape was passed in.
function findPackageName(args: any): string {
  return args?.pkgName ?? args?.options?.name ?? args?.name ?? args?.origin?.options?.name ?? args?.origin?.name ?? ''
}

/**
 * True if `pkgName` (or the package behind `args`) was configured via
 * `MF_PLUGIN_ALLOWED_PACKAGE_GROUPS`, either by exact package name or by its section/group
 * (e.g. "@onecx" matches "@onecx/angular-utils"). Packages that don't match are left to Module
 * Federation's normal, unmodified resolution.
 */
export function isPartOfAllowedPackageOrPackageGroupMFPlugin(args: any, originalPkgName?: string): boolean {
  const allowedPackageGroups = getStore().allowedPackageGroups ?? []
  const pkgName = originalPkgName ?? findPackageName(args)
  if (pkgName === '') return false
  const packageGroup = getSection(pkgName)
  return (
    allowedPackageGroups.includes(pkgName) ||
    allowedPackageGroups.some((pkg) => pkgName?.startsWith(pkg)) ||
    allowedPackageGroups.includes(packageGroup) ||
    allowedPackageGroups.some((pkg) => packageGroup?.startsWith(pkg))
  )
}
