import { NgModule } from '@angular/core'
import { BrowserAnimationsModule } from '@angular/platform-browser/animations'
import { RouterModule } from '@angular/router'
import { provideTranslationPathFromMeta } from '@onecx/angular-utils'
import { CurrentLocationTopic } from '@onecx/integration-interface'

import { AppComponent } from './app.component'
import { appRoutes } from './app.routes'
import { AppLoadingSpinnerComponent } from './shell/components/app-loading-spinner/app-loading-spinner.component'
import { GlobalErrorComponent } from './shell/components/error-component/global-error.component'
import { PortalViewportComponent } from './shell/components/portal-viewport/portal-viewport.component'
import { syncHistoryWithLocationTopic } from './shell/initializers/history-location-sync.utils'
import { provideShellFoundation, shellAppIdProvider } from './shell/providers/foundation.providers'
import { provideShellStartup } from './shell/providers/startup.providers'
import { provideShellUiLibraries } from './shell/providers/ui-library.providers'
import { provideWorkspace } from './shell/providers/workspace.providers'

const currentLocationTopic = new CurrentLocationTopic()
syncHistoryWithLocationTopic(currentLocationTopic)

@NgModule({
  declarations: [AppComponent],
  imports: [
    BrowserAnimationsModule,
    RouterModule.forRoot(appRoutes),
    PortalViewportComponent,
    GlobalErrorComponent,
    AppLoadingSpinnerComponent
  ],
  providers: [
    provideShellFoundation(),
    provideWorkspace(currentLocationTopic),
    provideShellUiLibraries(),
    // Has to stay in this file: the translation path is derived from the URL of the module that declares it
    provideTranslationPathFromMeta(import.meta.url, 'assets/i18n/'),
    provideShellStartup(),
    shellAppIdProvider
  ],
  bootstrap: [AppComponent]
})
export class AppModule {}
