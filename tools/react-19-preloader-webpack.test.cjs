const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

class FakeModuleFederationPlugin {
  constructor(options) {
    this._options = options
  }
}

const moduleFederationConfig = { name: 'remote' }
const nxPlugin = Symbol('nx')
const moduleFederationPlugin = Symbol('module-federation')

function loadConfigModule() {
  const file = path.join(__dirname, '../pre_loaders/react-19/webpack.config.ts')
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  })
  const calls = {}
  const stubs = {
    './module-federation.config': moduleFederationConfig,
    '@nx/react/module-federation': {
      withModuleFederation: (...args) => {
        calls.moduleFederation = args
        return moduleFederationPlugin
      }
    },
    '@nx/webpack': { composePlugins: (...plugins) => plugins, withNx: () => nxPlugin },
    '@module-federation/enhanced/webpack': { ModuleFederationPlugin: FakeModuleFederationPlugin }
  }
  const module_ = { exports: {} }
  new Function('require', 'module', 'exports', outputText)((id) => stubs[id], module_, module_.exports)
  return { plugins: module_.exports.default, calls }
}

function applyPreloaderPlugin(baseConfig) {
  return loadConfigModule().plugins.at(-1)(baseConfig)
}

test('given the preloader config, when loaded, then Nx and react_19 module federation run before the preloader plugin', () => {
  const { plugins, calls } = loadConfigModule()

  assert.equal(plugins.length, 3)
  assert.deepEqual(plugins.slice(0, 2), [nxPlugin, moduleFederationPlugin])
  assert.deepEqual(calls.moduleFederation, [moduleFederationConfig, { shareScope: 'react_19' }])
})

test('given a module federation plugin, when applied, then it emits an ESM remote entry', () => {
  const mfPlugin = new FakeModuleFederationPlugin({ name: 'remote', filename: 'remoteEntry.js' })
  const otherPlugin = { _options: { filename: 'other.js' } }

  const result = applyPreloaderPlugin({ plugins: [otherPlugin, mfPlugin] })

  assert.deepEqual(result.plugins, [otherPlugin, mfPlugin])
  assert.equal(result.plugins[1], mfPlugin)
  assert.deepEqual(mfPlugin._options, { name: 'remote', filename: 'remoteEntry.mjs', library: { type: 'module' } })
  assert.deepEqual(otherPlugin._options, { filename: 'other.js' })
})

test('given no module federation plugin, when applied, then the plugins stay unchanged', () => {
  const otherPlugin = { _options: { filename: 'other.js' } }

  const result = applyPreloaderPlugin({ plugins: [otherPlugin] })

  assert.deepEqual(result.plugins, [otherPlugin])
  assert.deepEqual(otherPlugin._options, { filename: 'other.js' })
})

test('given a base config, when applied, then its settings are kept and ESM output is enabled', () => {
  const result = applyPreloaderPlugin({
    mode: 'production',
    experiments: { topLevelAwait: true },
    output: { path: '/dist', publicPath: '/' }
  })

  assert.equal(result.mode, 'production')
  assert.equal(result.devtool, 'source-map')
  assert.deepEqual(result.experiments, { topLevelAwait: true, outputModule: true })
  assert.deepEqual(result.output, {
    path: '/dist',
    publicPath: 'auto',
    devtoolNamespace: 'onecx-react-19-loader',
    uniqueName: 'zzz_onecx-react-19-loader',
    module: true
  })
})

test('given existing resolve settings, when applied, then Node built-ins and quill are disabled', () => {
  const result = applyPreloaderPlugin({
    resolve: { extensions: ['.ts'], fallback: { buffer: 'buffer', fs: 'fs' }, alias: { src: './src' } }
  })

  const builtins = 'path os fs tty crypto stream zlib http https net tls child_process url util module'.split(' ')
  assert.deepEqual(result.resolve, {
    extensions: ['.ts'],
    fallback: { buffer: 'buffer', ...Object.fromEntries(builtins.map((name) => [name, false])) },
    alias: { src: './src', quill: false }
  })
})

test('given parser settings, when applied, then import.meta parsing is disabled and other settings are kept', () => {
  const result = applyPreloaderPlugin({
    module: { rules: ['rule'], parser: { css: { url: false }, javascript: { dynamicImportMode: 'lazy' } } }
  })

  assert.deepEqual(result.module, {
    rules: ['rule'],
    parser: { css: { url: false }, javascript: { dynamicImportMode: 'lazy', importMeta: false } }
  })
})

test('given a config without module settings, when applied, then only the import.meta parser setting is added', () => {
  const result = applyPreloaderPlugin({})

  assert.deepEqual(result.module, { parser: { javascript: { importMeta: false } } })
})
