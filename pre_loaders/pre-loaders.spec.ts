import { ensurePreloaderModuleLoaded } from 'src/app/shell/utils/preloader.utils'

import {
  buildConfig,
  expectedByShell,
  moduleFederationOf,
  moduleFederationOptions,
  preLoaders,
  startPreLoader
} from './build.harness'

const baseConfig = () => ({
  mode: 'production',
  devtool: 'eval',
  plugins: ['base-plugin'],
  output: { path: '/dist', publicPath: '/' },
  module: { rules: ['rule'], parser: { css: { url: false }, javascript: { dynamicImportMode: 'lazy' } } }
})

it('given the pre-loaders, when listed, then there are some', () => {
  expect(preLoaders).not.toEqual([])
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

  it('given the generated imports of all packages, when the pre-loader is bundled, then it reaches them', async () => {
    const { loadSharedPackages } = await startPreLoader(name)

    await expect(loadSharedPackages()).resolves.toMatchObject({ isGenerated: true })
  })

  it('given the shell, when it loads the pre-loader, then the module and the share scope exist', async () => {
    const { exposedModule, shareScope } = expectedByShell(name)

    const options = moduleFederationOptions(await buildConfig(name))

    expect(options).toMatchObject({ shareScope, exposes: { [`./${exposedModule}`]: 'src/main.ts' } })
  })

  it('given a base config, when built, then its settings are kept and paths depend on where it is served', async () => {
    const config = await buildConfig(name, baseConfig())

    expect(config).toMatchObject({ mode: 'production', output: { path: '/dist', publicPath: 'auto' } })
    expect(config['plugins'][0]).toBe('base-plugin')
    expect(config['module'].rules).toEqual(['rule'])
    expect(config['module'].parser).toEqual({
      css: { url: false },
      javascript: { dynamicImportMode: 'lazy', importMeta: false }
    })
  })

  it('given a library without a recommendation, when shared, then it is not shared', async () => {
    const { shared } = await moduleFederationOf(name)

    expect(shared('lodash', { singleton: true })).toBe(false)
  })
})

it.each([
  ['angular-18', 'source-map'],
  ['angular-19', 'source-map'],
  ['angular-20', 'source-map'],
  ['angular-21', 'the one of the base config'],
  ['angular-22', 'the one of the base config'],
  ['react-19', 'source-map']
])('given %s, when built, then the devtool is %s', async (name, devtool) => {
  const config = await buildConfig(name, { devtool: 'the one of the base config' })

  expect(config['devtool']).toBe(devtool)
})

it('given all pre-loaders, when built, then their bundles do not overwrite each other', async () => {
  const outputs = await Promise.all(preLoaders.map(async (name) => (await buildConfig(name))['output']))

  expect(new Set(outputs.map(({ uniqueName }) => uniqueName)).size).toBe(preLoaders.length)
  expect(new Set(outputs.map(({ devtoolNamespace }) => devtoolNamespace)).size).toBe(preLoaders.length)
})
