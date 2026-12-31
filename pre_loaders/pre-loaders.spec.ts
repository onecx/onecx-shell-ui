import {
  buildConfig,
  expectedByShell,
  moduleFederationOf,
  moduleFederationOptions,
  preLoaders,
  startPreLoader
} from './build.harness'
import { angularSourcePatchRule } from './angular-preloader-webpack.config'

// The prefix of the unique name decides which pre-loader provides a package that several share in the same version.
const builds: Record<string, { uniqueName: string; devtool: string; module?: boolean; library?: object }> = {
  'angular-18': { uniqueName: '\u{10FFFF}onecx-angular-18-loader', devtool: 'source-map' },
  'angular-19': { uniqueName: '\u{10FFFF}onecx-angular-19-loader', devtool: 'source-map' },
  'angular-20': { uniqueName: 'zzz_onecx-angular-20-loader', devtool: 'source-map' },
  'angular-21': { uniqueName: 'zzz_onecx-angular-21-loader', devtool: 'eval' },
  'angular-22': { uniqueName: 'zzz_onecx-angular-22-loader', devtool: 'eval' },
  'react-19': {
    uniqueName: 'zzz_onecx-react-19-loader',
    devtool: 'source-map',
    module: true,
    library: { type: 'module' }
  }
}

/** The pre-loaders of Angular patch how it creates styles. */
const patchRules = (name: string) => (name.startsWith('angular') ? [angularSourcePatchRule] : [])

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

    expect(window.onecxPreloaders[expectedByShell(name).windowKey]).toBe(true)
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
      filename: expect.any(String),
      library: builds[name].library
    })
    expect(options['exposes']).toEqual({ [`./${exposedModule}`]: 'src/main.ts' })
  })

  it('given a base config, when built, then its settings are kept and import.meta is left to the browser', async () => {
    const config = await buildConfig(name, baseConfig())

    expect(config['mode']).toBe('production')
    expect(config.plugins[0]).toBe('base-plugin')
    expect(config['module']).toEqual({
      rules: ['rule', ...patchRules(name)],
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

const ownParser = { javascript: { importMeta: false } }

it.each([
  ['angular-18', { rules: [angularSourcePatchRule], parser: ownParser }],
  ['react-19', { parser: ownParser }]
])('given %s and no module settings, when built, then it adds its own', async (name, module) => {
  const config = await buildConfig(name, { module: undefined })

  expect(config['module']).toEqual(module)
})
