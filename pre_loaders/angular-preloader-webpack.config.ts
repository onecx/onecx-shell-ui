export interface PreloaderModuleRule {
  test: (module: { resource?: string }) => boolean
  operations: unknown[]
}

export interface PreloaderWebpackOptions {
  config: unknown
  withModuleFederation: (config: any, opts: { shareScope: string }) => Promise<(base: any) => any>
  ModifySourcePlugin: new (opts: any) => unknown
  ReplaceOperation: new (type: 'all', search: string, replace: string) => unknown
  devtoolNamespace: string
  uniqueName: string
  /** Module federation share scope, 'default' if omitted. */
  shareScope?: string
  /** 'source-map' if omitted; 'inherit' keeps the devtool of the base webpack config. */
  devtool?: 'source-map' | 'inherit'
  extraPrimeNgRules?: PreloaderModuleRule[]
}

function createPrimeNgModifyPlugin(options: PreloaderWebpackOptions): unknown {
  const { ModifySourcePlugin, ReplaceOperation, extraPrimeNgRules = [] } = options
  return new ModifySourcePlugin({
    rules: [
      {
        test: (module: { resource?: string }) => Boolean(module.resource?.includes('primeng')),
        operations: [
          new ReplaceOperation(
            'all',
            'document\\.createElement\\(',
            'document.createElementFromPrimeNg({"this": this, "arguments": Array.from(arguments)},'
          ),
          new ReplaceOperation('all', 'Theme.setLoadedStyleName', '(function(_){})')
        ]
      },
      ...extraPrimeNgRules
    ]
  })
}

function createAngularCoreModifyPlugin(options: PreloaderWebpackOptions): unknown {
  const { ModifySourcePlugin, ReplaceOperation } = options
  return new ModifySourcePlugin({
    rules: [
      {
        test: (module: { resource?: string }) => Boolean(module.resource?.includes('@angular/platform-browser')),
        operations: [
          new ReplaceOperation(
            'all',
            "this\\.doc\\.createElement\\(\\'style\\'",
            "this.doc.createElementFromSharedStylesHost({'this': this, 'arguments': Array.from(arguments)},'style'"
          )
        ]
      }
    ]
  })
}

function toPreloaderConfig(webpackConfig: any, options: PreloaderWebpackOptions, modifyPlugins: unknown[]) {
  const { devtool = 'source-map' } = options
  return {
    ...webpackConfig,
    ...(devtool === 'inherit' ? {} : { devtool }),
    plugins: [...(webpackConfig.plugins ?? []), ...modifyPlugins],
    output: {
      ...webpackConfig.output,
      publicPath: 'auto',
      devtoolNamespace: options.devtoolNamespace,
      uniqueName: options.uniqueName
    },
    module: {
      ...webpackConfig.module,
      parser: {
        ...webpackConfig.module?.parser,
        javascript: { ...webpackConfig.module?.parser?.javascript, importMeta: false }
      }
    }
  }
}

export function createPreloaderWebpackConfig(options: PreloaderWebpackOptions) {
  const modifyPlugins = [createPrimeNgModifyPlugin(options), createAngularCoreModifyPlugin(options)]
  const { shareScope = 'default' } = options
  return async function (baseConfig: any) {
    const withMf = await options.withModuleFederation(options.config, { shareScope })
    return toPreloaderConfig(withMf(baseConfig), options, modifyPlugins)
  }
}
