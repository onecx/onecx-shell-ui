const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')

const { checkParity, formatReport } = require('./preloader-parity.js')
const { sharedEntriesFromConfig } = require('./preloader-parity-shared.js')

const CORE = '@angular/core'

const entry = (settings = {}) => ({ shareScope: 'ng', singleton: true, requiredVersion: '^22', ...settings })

// a project is its Angular range, its other dependencies, the installed versions and the shared map of its build
function project({
  angular = '^22.0.0',
  dependencies = {},
  installed = { [CORE]: '22.0.0' },
  shared = { [CORE]: entry() }
} = {}) {
  return { angular, dependencies, installed, shared }
}

async function check(t, { shell = project(), preloaders }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'preloader-parity-test-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const sharedMaps = new Map()
  const write = (directory, { angular, dependencies, installed, shared }) => {
    const packages = Object.fromEntries(
      Object.entries(installed).map(([name, version]) => [`node_modules/${name}`, { version }])
    )
    fs.mkdirSync(directory, { recursive: true })
    fs.writeFileSync(
      path.join(directory, 'package.json'),
      JSON.stringify({ dependencies: { ...dependencies, [CORE]: angular } })
    )
    fs.writeFileSync(path.join(directory, 'package-lock.json'), JSON.stringify({ packages }))
    sharedMaps.set(directory, shared)
  }
  write(root, shell)
  for (const [name, preloader] of Object.entries(preloaders)) {
    write(path.join(root, 'pre_loaders', name), preloader)
  }
  return checkParity({ root, loadShared: async (directory) => sharedMaps.get(directory) })
}

test('given the same shared entries and versions, when checked, then there is no violation', async (t) => {
  const result = await check(t, { preloaders: { next: project() } })

  assert.deepEqual(result.violations, [])
  assert.deepEqual(result.warnings, [])
  assert.match(formatReport(result), /PASSED/)
})

test('given an entry only the pre-loader shares, when checked, then it is reported', async (t) => {
  const preloader = project({ shared: { [CORE]: entry(), [`${CORE}/testing`]: entry() } })

  const result = await check(t, { preloaders: { next: preloader } })

  assert.deepEqual(result.violations, ['next @angular/core/testing: not shared by the shell'])
  assert.match(formatReport(result), /FAILED: 1/)
})

test('given a shared package the shell does not depend on, when checked, then it is ignored', async (t) => {
  const preloader = project({ shared: { [CORE]: entry(), '@ngrx/store/testing': entry() } })

  const result = await check(t, { preloaders: { next: preloader } })

  assert.deepEqual(result.violations, [])
})

test('given a common package only the pre-loader shares, when checked, then it is reported', async (t) => {
  const shell = project({ dependencies: { '@ngrx/store': '^22' } })
  const preloader = project({ shared: { [CORE]: entry(), '@ngrx/store/testing': entry() } })

  const result = await check(t, { shell, preloaders: { next: preloader } })

  assert.deepEqual(result.violations, ['next @ngrx/store/testing: not shared by the shell'])
})

test('given an entry only the shell shares, when checked, then it is ignored', async (t) => {
  const shell = project({ shared: { [CORE]: entry(), rxjs: entry() } })

  const result = await check(t, { shell, preloaders: { next: project() } })

  assert.deepEqual(result.violations, [])
})

test('given different share scopes, when checked, then it is reported', async (t) => {
  const preloader = project({ shared: { [CORE]: entry({ shareScope: 'default' }) } })

  const result = await check(t, { preloaders: { next: preloader } })

  assert.deepEqual(result.violations, ['next @angular/core: share scope shell ng, preloader default'])
})

test('given different versions of a shared package, when checked, then it is reported once', async (t) => {
  const shared = { [CORE]: entry(), [`${CORE}/testing`]: entry(), 'rxjs/operators': entry() }
  const shell = project({ shared, installed: { [CORE]: '22.1.0', rxjs: '7.8.2' } })
  const preloader = project({ shared, installed: { [CORE]: '22.0.0', rxjs: '7.8.1' } })

  const result = await check(t, { shell, preloaders: { next: preloader } })

  assert.deepEqual(result.violations, [
    'next @angular/core: shell 22.1.0, preloader 22.0.0 (version mismatch)',
    'next rxjs: shell 7.8.2, preloader 7.8.1 (version mismatch)'
  ])
})

test('given an installed package neither side shares, when its versions differ, then it is ignored', async (t) => {
  const shell = project({ installed: { [CORE]: '22.0.0', nx: '23.3.0' } })
  const preloader = project({ installed: { [CORE]: '22.0.0', nx: '23.2.0' } })

  const result = await check(t, { shell, preloaders: { next: preloader } })

  assert.deepEqual(result.violations, [])
})

test('given differing singleton settings, when checked, then they are reported', async (t) => {
  const shell = project({ shared: { [CORE]: entry({ singleton: false }) } })

  const result = await check(t, { shell, preloaders: { next: project() } })

  assert.deepEqual(result.violations, ['next @angular/core: singleton shell false, preloader true'])
})

test('given differing required versions, when checked, then it only warns', async (t) => {
  const shared = { [CORE]: entry(), [`${CORE}/testing`]: entry() }
  const pinned = {
    [CORE]: entry({ requiredVersion: '22.0.0' }),
    [`${CORE}/testing`]: entry({ requiredVersion: '22.0.0' })
  }

  const result = await check(t, { shell: project({ shared: pinned }), preloaders: { next: project({ shared }) } })

  assert.deepEqual(result.violations, [])
  assert.deepEqual(result.warnings, [
    'next requiredVersion: shell 22.0.0, preloader ^22: @angular/core, @angular/core/testing'
  ])
})

test('given pre-loaders of other majors or without Angular, when checked, then they are ignored', async (t) => {
  const result = await check(t, {
    preloaders: {
      older: project({ angular: '^21.0.0', shared: { legacy: entry() } }),
      react: project({ angular: null, shared: { react: entry() } }),
      same: project()
    }
  })

  assert.deepEqual(result.preloaders, ['same'])
  assert.deepEqual(result.violations, [])
})

test('given a shared package missing from the lockfile, when checked, then the check errors', async (t) => {
  const preloader = project({ installed: {} })

  await assert.rejects(check(t, { preloaders: { next: preloader } }), /missing from/)
})

test('given a build config with a federation plugin, when read, then its entries carry their share scope', () => {
  class ModuleFederationPlugin {
    _options = {
      shareScope: 'ng',
      shared: {
        rxjs: { singleton: false, requiredVersion: '~7', eager: true },
        other: { shareScope: 'own' }
      }
    }
  }

  assert.deepEqual(sharedEntriesFromConfig({ plugins: [new ModuleFederationPlugin()] }), {
    rxjs: { shareScope: 'ng', singleton: false, requiredVersion: '~7' },
    other: { shareScope: 'own', singleton: undefined, requiredVersion: undefined }
  })
})

test('given a build config without a federation plugin, when read, then it errors', () => {
  assert.throws(() => sharedEntriesFromConfig({ plugins: [] }), /no ModuleFederationPlugin shared map/)
})
