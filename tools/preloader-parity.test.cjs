const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')

const { checkParity, formatReport } = require('./preloader-parity.js')
const { sharedPackagesFromConfig } = require('./preloader-parity-shared.js')

const CORE = '@angular/core'

// each dependency entry is [declared range, installed version]
function writeProject(directory, { dependencies = {}, devDependencies = {} }) {
  const ranges = (entries) => Object.fromEntries(Object.entries(entries).map(([name, [range]]) => [name, range]))
  const packages = Object.fromEntries(
    Object.entries({ ...devDependencies, ...dependencies }).map(([name, [, version]]) => [
      `node_modules/${name}`,
      { version }
    ])
  )
  const manifest = { dependencies: ranges(dependencies), devDependencies: ranges(devDependencies) }
  fs.mkdirSync(directory, { recursive: true })
  fs.writeFileSync(path.join(directory, 'package.json'), JSON.stringify(manifest))
  fs.writeFileSync(path.join(directory, 'package-lock.json'), JSON.stringify({ packages }))
}

function check(t, { shell, preloaders, sharedPackages = [CORE] }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'preloader-parity-test-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  writeProject(root, shell)
  for (const [name, project] of Object.entries(preloaders)) {
    writeProject(path.join(root, 'pre_loaders', name), project)
  }
  return checkParity({ root, sharedPackages })
}

const angular = (version, extra = {}) => ({ dependencies: { [CORE]: [`^${version}`, version], ...extra } })

test('given equal and shared common packages, when checked, then there is no violation', (t) => {
  const result = check(t, { shell: angular('22.1.0'), preloaders: { next: angular('22.1.0') } })

  assert.deepEqual(result.violations, [])
  assert.match(formatReport(result), /PASSED/)
})

test('given a different installed version, when checked, then both versions are reported', (t) => {
  const result = check(t, { shell: angular('22.1.0'), preloaders: { next: angular('22.0.0') } })

  assert.deepEqual(result.violations, ['next @angular/core: shell 22.1.0, preloader 22.0.0 (version mismatch)'])
})

test('given a common runtime package the shell does not share, when checked, then it is reported', (t) => {
  const project = angular('22.0.0', { rxjs: ['~7.8.0', '7.8.2'] })

  const result = check(t, { shell: project, preloaders: { next: project } })

  assert.deepEqual(result.violations, ['next rxjs: shell 7.8.2, preloader 7.8.2, not shared by the shell'])
})

test('given only a sub entry point is shared, when checked, then the package counts as shared', (t) => {
  const result = check(t, {
    shell: angular('22.0.0'),
    preloaders: { next: angular('22.0.0') },
    sharedPackages: [`${CORE}/rxjs-interop`]
  })

  assert.deepEqual(result.violations, [])
})

test('given a common devDependency, when checked, then only its version matters', (t) => {
  const withTool = (version) => ({ ...angular('22.0.0'), devDependencies: { nx: ['23', version] } })

  const result = check(t, { shell: withTool('23.3.0'), preloaders: { next: withTool('23.2.0') } })

  assert.deepEqual(result.violations, ['next nx: shell 23.3.0, preloader 23.2.0 (version mismatch)'])
})

test('given a runtime dependency on one side only, when checked, then it must be shared', (t) => {
  const shell = { ...angular('22.0.0'), devDependencies: { cdk: ['22', '22.0.0'] } }
  const preloader = angular('22.0.0', { cdk: ['22', '22.0.0'] })

  const result = check(t, { shell, preloaders: { next: preloader } })

  assert.match(result.violations.join(), /cdk: .*not shared/)
})

test('given differing declared ranges with equal versions, when checked, then it only warns', (t) => {
  const result = check(t, {
    shell: angular('22.0.0'),
    preloaders: { next: { dependencies: { [CORE]: ['~22.0.0', '22.0.0'] } } }
  })

  assert.deepEqual(result.violations, [])
  assert.deepEqual(result.warnings, ['next @angular/core: shell ^22.0.0, preloader ~22.0.0'])
})

test('given pre-loaders of other majors or without Angular, when checked, then they are ignored', (t) => {
  const result = check(t, {
    shell: angular('23.0.0'),
    preloaders: {
      older: angular('22.0.0'),
      react: { dependencies: { react: ['^19', '19.0.0'] } },
      same: angular('23.0.0')
    }
  })

  assert.deepEqual(result.preloaders, ['same'])
  assert.deepEqual(result.violations, [])
})

test('given a declared package missing from the lockfile, when checked, then the check errors', (t) => {
  const preloader = { dependencies: { [CORE]: ['^22', ''] } }

  assert.throws(() => check(t, { shell: angular('22.0.0'), preloaders: { next: preloader } }), /missing from/)
})

test('given a build config with a federation plugin, when read, then its shared packages are returned', () => {
  class ModuleFederationPlugin {
    _options = { shared: { rxjs: {} } }
  }

  assert.deepEqual(sharedPackagesFromConfig({ plugins: [new ModuleFederationPlugin()] }), ['rxjs'])
})

test('given a build config without a federation plugin, when read, then it errors', () => {
  assert.throws(() => sharedPackagesFromConfig({ plugins: [] }), /no ModuleFederationPlugin shared map/)
})
