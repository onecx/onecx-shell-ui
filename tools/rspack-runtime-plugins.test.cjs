const assert = require('node:assert/strict')
const path = require('node:path')
const { test } = require('node:test')

const { resolveRuntimePlugins } = require('../rspack.runtime-plugins.js')

const DEV_REMOTES = { NX_MF_DEV_REMOTES: '[]' }

test('given dev remotes, when resolving, then the Nx runtime library control plugin is added', () => {
  const plugins = resolveRuntimePlugins(DEV_REMOTES, {})

  assert.deepEqual(
    plugins.map((plugin) => path.basename(plugin)),
    ['runtime-library-control.plugin.js']
  )
})

test('given no dev remotes, when resolving, then there are no runtime plugins', () => {
  assert.equal(resolveRuntimePlugins({}, {}), undefined)
})

test('given the plugin is disabled, when resolving, then there are no runtime plugins', () => {
  assert.equal(resolveRuntimePlugins(DEV_REMOTES, { disableNxRuntimeLibraryControlPlugin: true }), undefined)
})
