/**
 * Fails when a pre-loader built with the shell's Angular major drifts from the shell.
 *
 * For every `pre_loaders/*` whose `@angular/core` major (package.json) equals the
 * shell's, every package declared by both must
 *   - be installed (package-lock.json) in the same version, and
 *   - if it is a runtime dependency (in `dependencies` of either side), be shared by
 *     the shell's module federation config.
 * Common devDependencies are checked for versions only, not for sharing.
 * Differing declared ranges are reported as warnings and do not fail the check.
 *
 * Exit codes: 0 ok, 1 violations, 2 the check itself could not run.
 * Run from the repository root after installing the root dependencies (the shared
 * map is read from the real rspack.config.ts).
 */
const fs = require('node:fs')
const path = require('node:path')
const { loadSharedPackages } = require('./preloader-parity-shared.js')

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))

function readProject(directory) {
  const manifest = readJson(path.join(directory, 'package.json'))
  const lock = readJson(path.join(directory, 'package-lock.json'))
  const runtime = manifest.dependencies ?? {}
  return { runtime, declared: { ...manifest.devDependencies, ...runtime }, installed: lock.packages }
}

function angularMajor(project) {
  return project.declared['@angular/core']?.match(/\d+/)?.[0]
}

function installedVersion(project, name) {
  const version = project.installed[`node_modules/${name}`]?.version
  if (!version) {
    throw new Error(`${name} is declared but missing from package-lock.json`)
  }
  return version
}

function findMatchingPreloaders(root, major) {
  const directory = path.join(root, 'pre_loaders')
  return fs
    .readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(directory, entry.name, 'package.json')))
    .map((entry) => ({ name: entry.name, project: readProject(path.join(directory, entry.name)) }))
    .filter((preloader) => angularMajor(preloader.project) === major)
}

function isShared(sharedPackages, name) {
  return sharedPackages.some((key) => key === name || key.startsWith(`${name}/`))
}

function checkPackage(context, name) {
  const { shell, preloader, sharedPackages } = context
  const versions = [installedVersion(shell, name), installedVersion(preloader.project, name)]
  const ranges = [shell.declared[name], preloader.project.declared[name]]
  const isRuntime = name in shell.runtime || name in preloader.project.runtime
  const label = `${preloader.name} ${name}: shell ${versions[0]}, preloader ${versions[1]}`
  const violations = []
  if (versions[0] !== versions[1]) {
    violations.push(`${label} (version mismatch)`)
  }
  if (isRuntime && !isShared(sharedPackages, name)) {
    violations.push(`${label}, not shared by the shell`)
  }
  const warnings =
    ranges[0] === ranges[1] ? [] : [`${preloader.name} ${name}: shell ${ranges[0]}, preloader ${ranges[1]}`]
  return { violations, warnings }
}

function checkPreloader(context) {
  const { shell, preloader } = context
  const common = Object.keys(preloader.project.declared).filter((name) => name in shell.declared)
  return common.sort().map((name) => checkPackage(context, name))
}

function checkParity({ root, sharedPackages }) {
  const shell = readProject(root)
  const major = angularMajor(shell)
  if (!major) {
    throw new Error('the shell does not declare @angular/core')
  }
  const preloaders = findMatchingPreloaders(root, major)
  const results = preloaders.flatMap((preloader) => checkPreloader({ shell, preloader, sharedPackages }))
  return {
    major,
    preloaders: preloaders.map((preloader) => preloader.name),
    violations: results.flatMap((result) => result.violations),
    warnings: results.flatMap((result) => result.warnings)
  }
}

function formatReport(result) {
  const list = (title, lines) => (lines.length ? [`${title}:`, ...lines.map((line) => `  - ${line}`)] : [])
  const checked = result.preloaders.join(', ') || 'none'
  return [
    `Shell Angular major ${result.major}; matching pre-loaders: ${checked}`,
    'Runtime dependencies: version and sharing checked. Common devDependencies: versions only.',
    ...list('Differing declared ranges (warning only)', result.warnings),
    ...list('Violations', result.violations),
    result.violations.length ? `FAILED: ${result.violations.length} violation(s)` : 'PASSED'
  ].join('\n')
}

async function main() {
  const root = process.cwd()
  const result = checkParity({ root, sharedPackages: await loadSharedPackages(root) })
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
