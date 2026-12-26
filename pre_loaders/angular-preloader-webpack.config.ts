export interface PreloaderModuleRule {
  test: (module: { resource?: string }) => boolean
  operations: unknown[]
}

export interface PreloaderWebpackOptions {
  config: unknown
  withModuleFederation: (config: any, opts: { shareScope: string }) => Promise<(base: any) => any>
  ModifySourcePlugin: new (opts: { rules: PreloaderModuleRule[] }) => unknown
  ReplaceOperation: new (type: 'all', search: string, replace: string) => unknown
  devtoolNamespace: string
  uniqueName: string
  extraPrimeNgRules?: PreloaderModuleRule[]
}

function createPrimeNgModifyPlugin(options: PreloaderWebpackOptions): unknown {
  const { ModifySourcePlugin, ReplaceOperation, extraPrimeNgRules = [] } = options
  return new ModifySourcePlugin({
    rules: [
      {
        test: (module) => Boolean(module.resource?.includes('primeng')),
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
        test: (module) => Boolean(module.resource?.includes('@angular/platform-browser')),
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

export function createPreloaderWebpackConfig(options: PreloaderWebpackOptions) {
  const modifyPlugins = [createPrimeNgModifyPlugin(options), createAngularCoreModifyPlugin(options)]
  return async function (baseConfig: any) {
    const withMf = await options.withModuleFederation(options.config, { shareScope: 'default' })
    const webpackConfig = withMf(baseConfig)
    return {
      ...webpackConfig,
      devtool: 'source-map',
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
}
