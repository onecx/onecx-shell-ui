import config from './module-federation.config'
import { withModuleFederation } from '@nx/angular/module-federation'
import { ModifySourcePlugin, ReplaceOperation } from 'modify-source-webpack-plugin'
import { createPreloaderWebpackConfig } from '../angular-preloader-webpack.config'
import { PRIMENG_THEME_LISTENER_REPLACEMENTS } from '../primeng-theme-listener-patch'

export default createPreloaderWebpackConfig({
  config,
  withModuleFederation,
  ModifySourcePlugin,
  ReplaceOperation,
  devtoolNamespace: 'onecx-angular-20-loader',
  uniqueName: 'zzz_onecx-angular-20-loader',
  extraPrimeNgRules: [
    {
      test: (module) => Boolean(module.resource?.includes('primeng-basecomponent')),
      operations: PRIMENG_THEME_LISTENER_REPLACEMENTS.map(
        ({ search, replace }) => new ReplaceOperation('all', search, replace)
      )
    }
  ]
})
