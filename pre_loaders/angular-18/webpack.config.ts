import config from './module-federation.config'
import { withModuleFederation } from '@nx/angular/module-federation'
import { ModifySourcePlugin, ReplaceOperation } from 'modify-source-webpack-plugin'
import { createPreloaderWebpackConfig } from '../angular-preloader-webpack.config'

export default createPreloaderWebpackConfig({
  config,
  withModuleFederation,
  ModifySourcePlugin,
  ReplaceOperation,
  devtoolNamespace: 'onecx-angular-18-loader',
  uniqueName: '􏿿onecx-angular-18-loader'
})
