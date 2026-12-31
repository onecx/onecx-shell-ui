/**
 * A parsed semantic version. Only the numeric major/minor/patch triplet is tracked;
 * pre-release (e.g. "-beta.1") and build metadata (e.g. "+build5") are ignored.
 */
export interface Version {
  major: number
  minor: number
  patch: number
}

// Parses "^8.11.0-beta+build" -> { major: 8, minor: 11, patch: 0 }. A leading range prefix
// (e.g. "^", "~", ">=") and non-numeric parts are ignored/default to 0.
export function parseVersion(version: string): Version {
  const withoutRangePrefix = version.replace(/^[^\d]+/, '')
  const [core] = withoutRangePrefix.split('+')
  const [numericCore] = core.split('-')
  const [major, minor, patch] = numericCore.split('.').map((part) => Number.parseInt(part, 10) || 0)
  return { major, minor: minor ?? 0, patch: patch ?? 0 }
}

// Compares two CONCRETE versions (not ranges). Returns <0, 0, or >0, like Array#sort comparators.
export function compareVersions(a: string, b: string): number {
  const versionA = parseVersion(a)
  const versionB = parseVersion(b)
  if (versionA.major !== versionB.major) return versionA.major - versionB.major
  if (versionA.minor !== versionB.minor) return versionA.minor - versionB.minor
  return versionA.patch - versionB.patch
}

/**
 * A section's packages are normally released in lockstep with one identical requiredVersion
 * (e.g. every @onecx/* package ships the same version). This picks that common value.
 *
 * If packages in the same section ever declare different requiredVersion values, the most
 * frequently declared one wins; ties are broken by picking the highest version.
 */
export function pickRequiredVersion(versions: unknown[]): string {
  const occurrencesByVersion = new Map<string, number>()
  // Module Federation also allows a missing or `false` requiredVersion, which is no version to pick
  for (const version of versions.filter((value) => typeof value === 'string')) {
    occurrencesByVersion.set(version, (occurrencesByVersion.get(version) ?? 0) + 1)
  }

  let mostCommonVersion = ''
  let mostCommonCount = 0
  for (const [version, count] of occurrencesByVersion) {
    const isMoreCommon = count > mostCommonCount
    const isTiedButHigher = count === mostCommonCount && compareVersions(version, mostCommonVersion) > 0
    if (isMoreCommon || isTiedButHigher) {
      mostCommonVersion = version
      mostCommonCount = count
    }
  }
  return mostCommonVersion
}
