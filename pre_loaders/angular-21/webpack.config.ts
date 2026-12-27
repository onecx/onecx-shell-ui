import config from './module-federation.config'
import { withModuleFederation } from '@nx/angular/module-federation'
import { ModifySourcePlugin, ReplaceOperation } from 'modify-source-webpack-plugin'
import { createPreloaderWebpackConfig } from '../angular-preloader-webpack.config'

export default createPreloaderWebpackConfig({
  config,
  withModuleFederation,
  ModifySourcePlugin,
  ReplaceOperation,
  devtoolNamespace: 'onecx-angular-21-loader',
  uniqueName: 'zzz_onecx-angular-21-loader',
  shareScope: 'angular_21',
  devtool: 'inherit'
})
