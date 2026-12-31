import { TitleStrategy } from '@angular/router'
import { provideMissingTranslationHandler, provideTranslateLoader, provideTranslateService } from '@ngx-translate/core'
import { provideTokenInterceptor } from '@onecx/angular-auth'
import { APP_CONFIG } from '@onecx/angular-integration-interface'
import { MultiLanguageMissingTranslationHandler, OnecxTranslateLoader, SKIP_STYLE_SCOPING } from '@onecx/angular-utils'
import { provideThemeConfig } from '@onecx/angular-utils/theme/optimus'
import { provideAuthService } from '@onecx/shell-auth'
import { provideOptimus } from '@openng/optimus-ui/config'
import { environment } from 'src/environments/environment'

import { ShellTitleStrategy } from '../services/shell-title.strategy'

/** Translation, title, theme and authentication setup of the shell. */
export function provideShellUiLibraries() {
  return [
    provideTranslateService({
      defaultLanguage: 'en',
      loader: provideTranslateLoader(OnecxTranslateLoader),
      missingTranslationHandler: provideMissingTranslationHandler(MultiLanguageMissingTranslationHandler)
    }),
    { provide: TitleStrategy, useExisting: ShellTitleStrategy },
    provideThemeConfig(),
    provideTokenInterceptor(),
    provideAuthService(),
    provideOptimus(),
    { provide: SKIP_STYLE_SCOPING, useValue: true },
    { provide: APP_CONFIG, useValue: environment }
  ]
}
