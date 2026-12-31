import { bootstrapModule } from '@onecx/angular-webcomponents'
import { Capability, ShellCapabilityService } from '@onecx/angular-integration-interface'
import { AppModule } from './app/app.module'
import { ensureCreateOnecxElement } from './app/shell/utils/styles/dynamic-content.utils'
import { environment } from './environments/environment'

ShellCapabilityService.setCapabilities([
  Capability.PARAMETERS_TOPIC,
  Capability.CURRENT_LOCATION_TOPIC,
  Capability.ACTIVENESS_AWARE_MENUS,
  Capability.DOCUMENT_TITLE_TOPIC
])
// Patched libraries call it while the app initializes, so it cannot wait for the app initializers
ensureCreateOnecxElement()
bootstrapModule(AppModule, 'shell', environment.production)
