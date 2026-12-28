import type { createConfig } from '@nx/angular-rspack'

type AngularRspackOptions = Parameters<typeof createConfig>[0]['options']

/**
 * Preserve script/vendor source maps for non-development configurations.
 */
const SOURCE_MAP = { scripts: true, styles: false, vendor: true, hidden: false }

/**
 * Preserve the original production budgets.
 */
const PRODUCTION_BUDGETS: NonNullable<AngularRspackOptions['budgets']> = [
  { type: 'initial', maximumWarning: '1mb', maximumError: '5mb' },
  { type: 'anyComponentStyle', maximumWarning: '2kb', maximumError: '4kb' }
]

const PRELOADERS = ['angular-18', 'angular-19', 'angular-20', 'angular-21', 'angular-22', 'react-19']

/** Static files copied next to the application bundles. */
function buildAssets(): AngularRspackOptions['assets'] {
  return [
    './src/assets',
    {
      glob: '**/*',
      input: './pre_loaders/angular-18/node_modules/@onecx/portal-integration-angular/assets/',
      output: '/onecx-portal-lib/assets/'
    },
    ...['angular-accelerator', 'angular-utils', 'shell-core'].map((name) => ({
      glob: '**/*',
      input: `./node_modules/@onecx/${name}/assets/`,
      output: `/onecx-${name}/assets/`
    })),
    ...PRELOADERS.map((name) => ({
      glob: '**/*',
      input: `./pre_loaders/${name}/dist/onecx-${name}-loader`,
      output: `/pre_loaders/onecx-${name}-loader`
    }))
  ]
}

function buildStyles(): AngularRspackOptions['styles'] {
  return [
    { input: './src/splash.scss', inject: true },
    { input: './src/global-styles.scss', bundleName: 'global-styles', inject: true },
    { input: './src/shell-styles.css', bundleName: 'shell-styles', inject: false },
    { input: './src/portal-layout-styles.scss', bundleName: 'portal-layout-styles', inject: false }
  ]
}

function buildDevServer(configuration: string): AngularRspackOptions['devServer'] {
  const localEnv = configuration === 'local-env'
  return {
    hmr: false,
    liveReload: true,
    port: 5000,
    host: localEnv ? '0.0.0.0' : 'localhost',
    allowedHosts: localEnv ? true : undefined,
    publicHost: localEnv ? 'http://localhost:5000/onecx-shell/' : undefined,
    proxyConfig: localEnv ? 'proxy.local-env.conf.js' : 'proxy.conf.js'
  }
}

export function buildAngularRspackOptions(configuration: string): AngularRspackOptions {
  const development = configuration === 'development'
  const localEnv = configuration === 'local-env'
  return {
    root: __dirname,
    browser: './src/main.ts',
    index: './src/index.html',
    tsConfig: './tsconfig.app.json',
    polyfills: ['zone.js'],
    inlineStyleLanguage: 'scss',
    outputPath: { base: 'dist/onecx-shell-ui', browser: '.' },
    assets: buildAssets(),
    styles: buildStyles(),
    scripts: [],
    baseHref: localEnv ? '/onecx-shell/' : undefined,
    outputHashing: development ? 'none' : localEnv ? 'media' : 'all',
    optimization: !development,
    vendorChunk: development,
    namedChunks: development,
    extractLicenses: false,
    sourceMap: development ? true : SOURCE_MAP,
    budgets: configuration === 'production' ? PRODUCTION_BUDGETS : undefined,
    devServer: buildDevServer(configuration)
  }
}
