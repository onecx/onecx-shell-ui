import type { ModuleFederationRuntimePlugin } from '@module-federation/enhanced/runtime'
import {
  getSection,
  getStore,
  isPartOfAllowedPackageOrPackageGroupMFPlugin,
  type ResolvedSection,
  type SectionAppData,
  type ShareResolutionStore
} from './mf-share-store'
import { compareVersions, parseVersion, pickRequiredVersion } from './mf-version'

/**
 * Module Federation runtime plugin.
 *
 * Only applies to apps whose Module Federation runtime is built on
 * `@module-federation/enhanced` (i.e. apps that call `registerGlobalPlugins` and expose a
 * `shareScopeMap` compatible with it). Apps using a different (or no) Module Federation
 * runtime never invoke these hooks and are unaffected.
 *
 * Goal: packages belonging to the same "section" (npm scope, e.g. @angular, @onecx,
 * primeng, rxjs, ...) should all resolve to ONE consistent version across every
 * already-loaded app in the same share scope, instead of each app pinning its own
 * version independently.
 *
 * Flow:
 * - beforeInit: for the app currently initializing, record which of its shared packages
 *   belong to this plugin (allowed group + caret requiredVersion) and group them into
 *   sections. This is bookkeeping only; no version is picked here.
 * - beforeLoadShare: for the package about to be loaded, find (or reuse a cached) best
 *   already-registered candidate for its section, and force this app's requiredVersion
 *   for that package to the exact version the candidate provides.
 *
 * Candidates are matched by major version only; concrete versions are sorted locally.
 */

interface LoadingOrLoadedCandidate {
  version: string
  from: string
}

/**
 * Returns active registrations for a package, filtered to the required major (when present)
 * and sorted from highest to lowest version.
 */
function getLoadingOrLoadedCandidates(
  sharedScopeState: Record<string, any>,
  pkgName: string,
  requiredMajor?: string
): LoadingOrLoadedCandidate[] {
  return Object.entries(sharedScopeState[pkgName] ?? {})
    .filter(
      ([, registeredShare]: [string, any]) =>
        registeredShare?.from && (registeredShare.loaded || registeredShare.loading || registeredShare.lib)
    )
    .map(([version, registeredShare]: [string, any]) => ({ version, from: registeredShare.from as string }))
    .filter((candidate) => !requiredMajor || String(parseVersion(candidate.version).major) === requiredMajor)
    .sort((candidateA, candidateB) => compareVersions(candidateB.version, candidateA.version))
}

// The highest candidate (of the required major) whose version is registered for every package
// THIS app needs to stay aligned within the section (recorded in beforeInit).
function findBestLoadedCandidate(
  sharedScopeState: Record<string, any>,
  pkgName: string,
  thisApp: SectionAppData
): LoadingOrLoadedCandidate | undefined {
  const requiredMajor = /\d+/.exec(thisApp.requiredVersion ?? '')?.[0]
  return getLoadingOrLoadedCandidates(sharedScopeState, pkgName, requiredMajor).find((candidate) =>
    thisApp.packages.every((pkg) => !!sharedScopeState[pkg]?.[candidate.version])
  )
}

/**
 * Finds the version every package this app requires in `section` should align to.
 *
 * Among versions of `pkgName` that some app has already started loading or finished loading
 * (or already has a resolved `lib`), picks the highest one that is ALSO registered (by some app)
 * for every other package this app needs in the section. This re-uses what's already on the
 * page instead of adding a new copy.
 *
 * Returns `undefined` when there is nothing to align to yet: no complete candidate is loading or
 * loaded, or this app's own provided version is already higher than the best candidate. Either
 * way the caller does not cache the result, so a later `beforeLoadShare` call may retry.
 *
 * @param appProvidedVersion the CONCRETE version `appName` itself provides for `pkgName`
 *   (e.g. "8.11.0"), not a requiredVersion range.
 */
function resolveBestCandidate(
  appName: string,
  pkgName: string,
  thisApp: SectionAppData,
  sharedScope: string,
  origin: any,
  appProvidedVersion: string
): ResolvedSection | undefined {
  // Global, cross-app state for this share scope: { [pkgName]: { [version]: SharedEntry } }.
  const shareScopeMap = origin?.shareScopeMap ?? {}
  const sharedScopeState = shareScopeMap[sharedScope] ?? {}

  const bestCandidate = findBestLoadedCandidate(sharedScopeState, pkgName, thisApp)
  if (!bestCandidate) return undefined

  if (appProvidedVersion && compareVersions(appProvidedVersion, bestCandidate.version) > 0) {
    console.warn(
      `[MF][VersionResolver] Skipping alignment for "${appName}"/"${pkgName}": the version this app provides ` +
        `(${appProvidedVersion}) is higher than the best already-loaded candidate (${bestCandidate.version}); ` +
        `leaving resolution to Module Federation.`
    )
    return undefined
  }

  const versions = Object.fromEntries(thisApp.packages.map((pkg) => [pkg, bestCandidate.version]))
  return { candidateApp: bestCandidate.from, versions }
}

function hasCaretRequiredVersion(requiredVersion: unknown): requiredVersion is string {
  return typeof requiredVersion === 'string' && requiredVersion.startsWith('^')
}

// Finds this app's own entry for a shared package. `shareInfo[pkgName]` can list several apps.
function findAppShareEntry(entries: any, appName: string): any {
  const list = Array.isArray(entries) ? entries : [entries]
  return list.find((entry: any) => entry?.from === appName)
}

interface CollectedSectionData {
  versions: string[]
  packages: string[]
  packageMapping: Record<string, string>
}

/**
 * `beforeInit` runs once per app, as it registers its shared config with Module Federation.
 * Its ONLY job is bookkeeping: for each of that app's shared packages that belongs to an
 * allowed group and declares a caret (^) requiredVersion, record which section it belongs to
 * and what this app declared for it. No version is picked and no shared config is mutated here;
 * that happens later, in `beforeLoadShare`.
 */
function collectAppSectionData(args: any, appName: string): Record<string, CollectedSectionData> {
  const shared = args?.shareInfo ?? {}
  const sectionData: Record<string, CollectedSectionData> = {}

  for (const pkgName of Object.keys(shared)) {
    if (!isPartOfAllowedPackageOrPackageGroupMFPlugin(args, pkgName)) continue

    const entry = findAppShareEntry(shared[pkgName], appName)
    if (!entry) continue

    const requiredVersion = entry.shareConfig?.requiredVersion
    if (!hasCaretRequiredVersion(requiredVersion)) {
      console.warn(
        `[ModuleFederationPlugin] Always use a caret (^) for the "${pkgName}" shared by "${appName}". Current version: "${requiredVersion}"`
      )
    }

    const section = getSection(pkgName)
    sectionData[section] ??= { versions: [], packages: [], packageMapping: {} }
    sectionData[section].packages.push(pkgName)
    sectionData[section].versions.push(requiredVersion)
    sectionData[section].packageMapping[pkgName] = requiredVersion
  }

  return sectionData
}

// Persists the per-section data collected for appName so beforeLoadShare can look it up later.
function storeAppSectionData(
  store: ShareResolutionStore,
  appName: string,
  sectionData: Record<string, CollectedSectionData>
): void {
  for (const [section, data] of Object.entries(sectionData)) {
    store.sections[section] ??= { apps: {} }
    store.sections[section].apps[appName] = {
      requiredVersion: pickRequiredVersion(data.versions),
      packages: data.packages,
      packageMapping: data.packageMapping
    }
  }
}

function beforeInit(args: any) {
  try {
    const appName = args?.userOptions?.name ?? args?.origin?.name
    const store = getStore()
    const sectionData = collectAppSectionData(args, appName)
    storeAppSectionData(store, appName, sectionData)
  } catch (err) {
    console.error('[ModuleFederationPlugin] beforeInit error: ', err)
  }
  return args
}

// Returns the cached resolution of a section, resolving and caching it on a miss. A miss that
// resolves to nothing is not cached, so a later call retries.
function getOrResolveSection(
  resolvedSections: Record<string, ResolvedSection>,
  section: string,
  resolve: () => ResolvedSection | undefined
): ResolvedSection | undefined {
  if (Object.hasOwn(resolvedSections, section)) return resolvedSections[section]
  const resolution = resolve()
  if (resolution) resolvedSections[section] = resolution
  return resolution
}

// Forces this app's requiredVersion for the package being loaded to the section's best candidate.
function alignRequiredVersion(args: any): void {
  if (!isPartOfAllowedPackageOrPackageGroupMFPlugin(args, args.pkgName)) return

  const pkgName: string = args.pkgName
  const appName: string = args?.origin?.options?.name ?? args?.origin?.name
  const section = getSection(pkgName)
  const store = getStore()
  const thisApp = store.sections[section]?.apps?.[appName]
  const sharedScope = args.shareInfo?.scope[0] ?? ''
  const requiredVersion = args.shareInfo?.shareConfig?.requiredVersion

  if (!thisApp || !hasCaretRequiredVersion(requiredVersion)) return

  store.resolved[appName] ??= {}
  // args.shareInfo.version is the CONCRETE version this app provides for pkgName.
  const resolution = getOrResolveSection(store.resolved[appName], section, () =>
    resolveBestCandidate(appName, pkgName, thisApp, sharedScope, args.origin, args.shareInfo.version)
  )

  const exactVersion = resolution?.versions[pkgName]
  if (exactVersion && exactVersion !== requiredVersion) {
    args.shareInfo.shareConfig.requiredVersion = exactVersion
  }
}

/**
 * `beforeLoadShare` runs every time Module Federation is about to load a shared package.
 * For each package, it finds the best candidate version for its whole section (see
 * `resolveBestCandidate`) and caches that result per (app, section), so it is computed ONCE
 * per app/section instead of once per package. Later packages in the same section reuse the
 * cached candidate and simply look up their own exact version in it.
 */
function beforeLoadShare(args: any) {
  try {
    alignRequiredVersion(args)
  } catch (err) {
    console.error('[ModuleFederationPlugin] beforeLoadShare error: ', err)
  }
  return args
}

function errorLoadShare(args: any) {
  console.error('[ModuleFederationPlugin] errorLoadShare error: ', args)
  return args
}

/**
 * Creates the Module Federation runtime plugin that coordinates shared-package versions
 * across apps using the enhanced runtime. It records each app's shared-package sections
 * during `beforeInit` and aligns allowed packages to an already-loading or loaded version
 * during `beforeLoadShare`. Packages without a suitable candidate are left to Module
 * Federation's normal resolution.
 *
 * Load the runtime allowlist with `loadAllowedPackageGroupsForMFPlugin` before registering
 * this plugin so the hooks can identify which packages they should process.
 */
export default function mfRuntimePlugin(): ModuleFederationRuntimePlugin {
  const plugin: any = {
    name: 'OneCXModuleFederationPlugin',
    beforeInit,
    beforeLoadShare,
    errorLoadShare
  }

  return plugin as ModuleFederationRuntimePlugin
}

export { isPartOfAllowedPackageOrPackageGroupMFPlugin }
export { loadAllowedPackageGroupsForMFPlugin } from './mf-share-store'

// Exported for unit testing only; not meant to be used outside this module.
export {
  getStore,
  getSection,
  parseVersion,
  compareVersions,
  getLoadingOrLoadedCandidates,
  pickRequiredVersion,
  resolveBestCandidate,
  hasCaretRequiredVersion,
  findAppShareEntry,
  collectAppSectionData,
  storeAppSectionData
}
export { parseAllowedPackageGroups } from './mf-share-store'
export type { Version } from './mf-version'
export type { SectionData } from './mf-share-store'
export type { SectionAppData, ResolvedSection, ShareResolutionStore, CollectedSectionData, LoadingOrLoadedCandidate }
