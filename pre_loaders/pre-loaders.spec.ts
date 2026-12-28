import { ensurePreloaderModuleLoaded } from 'src/app/shell/utils/preloader.utils'

import {
  buildConfig,
  expectedByShell,
  moduleFederationOf,
  moduleFederationOptions,
  preLoaders,
  startPreLoader
} from './build.harness'

const remoteScript = { filename: 'remoteEntry.js' }
const remoteModule = { filename: 'remoteEntry.mjs', library: { type: 'module' } }

// The prefix of the unique name decides which pre-loader provides a package that several share in the same version.
const builds: Record<string, { uniqueName: string; devtool: string; remoteEntry: object; module?: boolean }> = {
  'angular-18': { uniqueName: '\u{10FFFF}onecx-angular-18-loader', devtool: 'source-map', remoteEntry: remoteScript },
  'angular-19': { uniqueName: '\u{10FFFF}onecx-angular-19-loader', devtool: 'source-map', remoteEntry: remoteScript },
  'angular-20': { uniqueName: 'zzz_onecx-angular-20-loader', devtool: 'source-map', remoteEntry: remoteScript },
  'angular-21': { uniqueName: 'zzz_onecx-angular-21-loader', devtool: 'eval', remoteEntry: remoteScript },
  'angular-22': { uniqueName: 'zzz_onecx-angular-22-loader', devtool: 'eval', remoteEntry: remoteScript },
  'react-19': {
    uniqueName: 'zzz_onecx-react-19-loader',
    devtool: 'source-map',
    remoteEntry: remoteModule,
    module: true
  }
}

const baseConfig = () => ({
  mode: 'production',
  devtool: 'eval',
  plugins: ['base-plugin'],
  output: { path: '/dist', publicPath: '/' },
  module: { rules: ['rule'], parser: { css: { url: false }, javascript: { dynamicImportMode: 'lazy' } } }
})

it('given the pre-loaders, when listed, then the expected build of each is known', () => {
  expect(preLoaders).toEqual(Object.keys(builds))
})

describe.each(preLoaders)('pre-loader %s', (name) => {
  beforeEach(() => vi.resetModules())
  afterEach(() => Reflect.deleteProperty(window, 'onecxPreloaders'))

  it('given a waiting shell, when the pre-loader starts, then the shell continues', async () => {
    window.onecxPreloaders = { 'another-one': true }

    await startPreLoader(name)

    await expect(ensurePreloaderModuleLoaded(expectedByShell(name))).resolves.toBe(true)
    expect(window.onecxPreloaders['another-one']).toBe(true)
  })

  it('given no registry of the shell, when the pre-loader starts, then it creates one', async () => {
    await startPreLoader(name)

    expect(window.onecxPreloaders).toEqual({ [name]: true })
  })

  it('given the generated list of packages, when the shared packages are loaded, then the list is imported', async () => {
    const { loadSharedPackages } = await startPreLoader(name)

    await expect(loadSharedPackages()).resolves.toMatchObject({ isGenerated: true })
  })

  it('given the shell, when it loads the pre-loader, then the module and the share scope exist', async () => {
    const { exposedModule, shareScope } = expectedByShell(name)

    const options = moduleFederationOptions(await buildConfig(name))

    expect(options).toEqual({
      ...(await moduleFederationOf(name)),
      name: builds[name].uniqueName,
      shareScope,
      ...builds[name].remoteEntry
    })
    expect(options['exposes']).toEqual({ [`./${exposedModule}`]: 'src/main.ts' })
  })

  it('given a base config, when built, then its settings are kept and import.meta is left to the browser', async () => {
    const config = await buildConfig(name, baseConfig())

    expect(config['mode']).toBe('production')
    expect(config.plugins[0]).toBe('base-plugin')
    expect(config['module']).toEqual({
      rules: ['rule'],
      parser: { css: { url: false }, javascript: { dynamicImportMode: 'lazy', importMeta: false } }
    })
  })

  it('given a library without a recommendation, when shared, then it is not shared', async () => {
    const { shared } = await moduleFederationOf(name)

    expect(shared('lodash', { singleton: true })).toBe(false)
  })
})

it.each(Object.entries(builds))('given %s, when built, then its output has its own name', async (name, build) => {
  const { uniqueName, devtool, module } = build

  const config = await buildConfig(name, baseConfig())

  expect(config['devtool']).toBe(devtool)
  expect(config['output']).toEqual({
    path: '/dist',
    publicPath: 'auto',
    devtoolNamespace: `onecx-${name}-loader`,
    uniqueName,
    module
  })
})

it.each(['angular-18', 'react-19'])(
  'given %s and no module settings, when built, then it adds its own',
  async (name) => {
    const config = await buildConfig(name, { module: undefined })

    expect(config['module']).toEqual({ parser: { javascript: { importMeta: false } } })
  }
)
