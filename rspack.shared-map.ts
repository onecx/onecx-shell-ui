import {
  applySharedFunction,
  getDependentPackagesForProject,
  sharePackages,
  shareWorkspaceLibraries
} from '@nx/module-federation'
import { createProjectGraphAsync, readCachedProjectGraph } from '@nx/devkit'
import mfConfig from './module-federation.config'

/**
 * Angular's default Module Federation shared packages, copied from
 * `@nx/module-federation`'s Angular framework config
 * (`DEFAULT_ANGULAR_PACKAGES_TO_SHARE`).
 */
const DEFAULT_ANGULAR_PACKAGES_TO_SHARE = ['@angular/core', '@angular/animations', '@angular/common']

/**
 * Npm packages excluded from the shared map, copied from
 * `@nx/module-federation`'s Angular framework config
 * (`DEFAULT_NPM_PACKAGES_TO_AVOID`).
 */
const NPM_PACKAGES_TO_AVOID = ['zone.js', '@nx/angular/mf', '@nrwl/angular/mf', '@nx/angular-rspack']

/**
 * `@angular/localize` eager-shared — mirrors `applyDefaultEagerPackages` with
 * `useRspack = false`, the path the original Angular framework config used (the
 * Rspack eager-extra package list is not applied because the app used the Angular,
 * not Rspack, MF path).
 */
const DEFAULT_PACKAGES_TO_LOAD_EAGERLY = ['@angular/localize', '@angular/localize/init']

type ProjectGraph = ReturnType<typeof readCachedProjectGraph>
type Dependencies = ReturnType<typeof getDependentPackagesForProject>
type SharedMap = ReturnType<typeof sharePackages>

async function loadProjectGraph(): Promise<ProjectGraph> {
  try {
    return readCachedProjectGraph()
  } catch {
    return await createProjectGraphAsync()
  }
}

/** Filter dependencies through the shared function (matching the framework path). */
function filterDependencies(dependencies: Dependencies) {
  if (!mfConfig.shared) return
  dependencies.workspaceLibraries = dependencies.workspaceLibraries.filter(
    (lib) => mfConfig.shared(lib.importKey, {}) !== false
  )
  dependencies.npmPackages = dependencies.npmPackages.filter((pkg) => mfConfig.shared(pkg, {}) !== false)
}

function shareNpmPackages(dependencyPackages: string[]): SharedMap {
  const npmPackages = sharePackages(
    Array.from(
      new Set([
        ...DEFAULT_ANGULAR_PACKAGES_TO_SHARE,
        ...dependencyPackages.filter((pkg) => !NPM_PACKAGES_TO_AVOID.includes(pkg))
      ])
    )
  )

  for (const pkgName of NPM_PACKAGES_TO_AVOID) {
    if (pkgName in npmPackages) {
      delete npmPackages[pkgName]
    }
  }
  return npmPackages
}

/** Apply the Angular eager defaults (useRspack = false). */
function applyEagerDefaults(shared: SharedMap) {
  for (const pkg of DEFAULT_PACKAGES_TO_LOAD_EAGERLY) {
    if (!shared[pkg]) {
      continue
    }
    shared[pkg] = { ...shared[pkg], eager: true }
  }
}

/**
 * Reconstruct the Module Federation shared map exactly the way
 * `@nx/module-federation`'s `buildModuleFederationConfig` does for the Angular
 * framework (see `module-federation-config.js`), so the shared map matches the
 * pre-migration behaviour.
 */
export async function buildSharedMap() {
  const projectGraph = await loadProjectGraph()

  const project = projectGraph.nodes[mfConfig.name]?.data
  if (!project) {
    throw Error(`Cannot find project "${mfConfig.name}". Check that the name is correct in module-federation.config.js`)
  }

  const dependencies = getDependentPackagesForProject(projectGraph, mfConfig.name)
  filterDependencies(dependencies)

  const sharedLibraries = shareWorkspaceLibraries(dependencies.workspaceLibraries, undefined, 'rspack')
  const npmPackages = shareNpmPackages(dependencies.npmPackages)
  const shared = {
    ...sharedLibraries.getLibraries(project.root),
    ...npmPackages
  }
  applyEagerDefaults(shared)

  // The OneCX shared-recommendations function runs last (matching the framework
  // path) and returns the final shared map.
  applySharedFunction(shared, mfConfig.shared)

  return { shared, sharedLibraries }
}
