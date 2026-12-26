/**
 * Fails when a pre-loader built with the shell's Angular major shares something
 * through module federation that the shell does not share the same way.
 *
 * For every `pre_loaders/*` whose `@angular/core` major (package.json) equals the
 * shell's, every entry of its shared map (subpaths included) that belongs to a
 * package the shell depends on as well must
 *   - be shared by the shell in the same share scope with the same `singleton` setting, and
 *   - come from a package installed (package-lock.json) in the same version.
 * Differing `requiredVersion` settings are reported as warnings.
 *
 * Exit codes: 0 ok, 1 violations, 2 the check itself could not run.
 * Run from the repository root after installing the dependencies of the root and of
 * the matching pre-loaders (the shared maps are read from the real build configs).
 */
const fs = require('node:fs')
const path = require('node:path')
const { loadSharedEntries } = require('./preloader-parity-shared.js')

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))

function angularMajor(directory) {
  return readJson(path.join(directory, 'package.json')).dependencies?.['@angular/core']?.match(/\d+/)?.[0]
}

function findMatchingPreloaders(root, major) {
  const directory = path.join(root, 'pre_loaders')
  return fs
    .readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(directory, entry.name, 'package.json')))
    .map((entry) => ({ name: entry.name, directory: path.join(directory, entry.name) }))
    .filter((preloader) => angularMajor(preloader.directory) === major)
}

// the package of a shared entry such as `@angular/common/locales/*`
const packageName = (entry) =>
  entry
    .split('/')
    .slice(0, entry.startsWith('@') ? 2 : 1)
    .join('/')

function installedVersion(packages, name) {
  const version = packages[`node_modules/${name}`]?.version
  if (!version) {
    throw new Error(`${name} is shared but missing from package-lock.json`)
  }
  return version
}

async function readProject(directory, loadShared) {
  const installed = readJson(path.join(directory, 'package-lock.json')).packages
  return { installed, shared: await loadShared(directory) }
}

function declaredPackages(directory) {
  const { dependencies, devDependencies } = readJson(path.join(directory, 'package.json'))
  return new Set(Object.keys({ ...dependencies, ...devDependencies }))
}

function sharingViolations(shell, preloader) {
  const common = Object.entries(preloader.shared).filter(([name]) => shell.declared.has(packageName(name)))
  return common.flatMap(([name, entry]) => {
    const ours = shell.shared[name]
    if (!ours) {
      return [`${preloader.name} ${name}: not shared by the shell`]
    }
    return [
      ['share scope', ours.shareScope, entry.shareScope],
      ['singleton', ours.singleton, entry.singleton]
    ]
      .filter(([, shellValue, preloaderValue]) => shellValue !== preloaderValue)
      .map(
        ([setting, shellValue, preloaderValue]) =>
          `${preloader.name} ${name}: ${setting} shell ${shellValue}, preloader ${preloaderValue}`
      )
  })
}

function versionViolations(shell, preloader) {
  const names = Object.keys(preloader.shared).filter((name) => name in shell.shared)
  return [...new Set(names.map(packageName))].flatMap((name) => {
    const versions = [installedVersion(shell.installed, name), installedVersion(preloader.installed, name)]
    return versions[0] === versions[1]
      ? []
      : [`${preloader.name} ${name}: shell ${versions[0]}, preloader ${versions[1]} (version mismatch)`]
  })
}

// one line per distinct difference, followed by all entries that have it
function requiredVersionWarnings(shell, preloader) {
  const entriesByDifference = new Map()
  for (const [name, entry] of Object.entries(preloader.shared)) {
    const ours = shell.shared[name]
    if (ours && ours.requiredVersion !== entry.requiredVersion) {
      const difference = `${preloader.name} requiredVersion: shell ${ours.requiredVersion}, preloader ${entry.requiredVersion}`
      entriesByDifference.set(difference, [...(entriesByDifference.get(difference) ?? []), name])
    }
  }
  return [...entriesByDifference].map(([difference, names]) => `${difference}: ${names.join(', ')}`)
}

async function checkParity({ root, loadShared = loadSharedEntries }) {
  const major = angularMajor(root)
  if (!major) {
    throw new Error('the shell does not declare @angular/core')
  }
  const matching = findMatchingPreloaders(root, major)
  const shell = { declared: declaredPackages(root), ...(await readProject(root, loadShared)) }
  const violations = []
  const warnings = []
  for (const { name, directory } of matching) {
    const preloader = { name, ...(await readProject(directory, loadShared)) }
    violations.push(...sharingViolations(shell, preloader), ...versionViolations(shell, preloader))
    warnings.push(...requiredVersionWarnings(shell, preloader))
  }
  return { major, preloaders: matching.map((preloader) => preloader.name), violations, warnings }
}

function formatReport(result) {
  const list = (title, lines) => (lines.length ? [`${title}:`, ...lines.map((line) => `  - ${line}`)] : [])
  const checked = result.preloaders.join(', ') || 'none'
  return [
    `Shell Angular major ${result.major}; matching pre-loaders: ${checked}`,
    ...list('Differing required versions (warning only)', result.warnings),
    ...list('Violations', result.violations),
    result.violations.length ? `FAILED: ${result.violations.length} violation(s)` : 'PASSED'
  ].join('\n')
}

async function main() {
  const result = await checkParity({ root: process.cwd() })
  console.log(formatReport(result))
  process.exitCode = result.violations.length ? 1 : 0
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error)
    process.exitCode = 2
  })
}

module.exports = { checkParity, formatReport }
