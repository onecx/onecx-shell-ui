import { AsyncPipe } from '@angular/common'

import { TranslateModule } from '@ngx-translate/core'

import { AppLoadingSpinnerComponent } from '../app-loading-spinner/app-loading-spinner.component'
import { GlobalErrorComponent } from '../error-component/global-error.component'

/** What the portal viewport template needs to render its own markup, without the remote slot groups */
export const shellMarkupImports = [AsyncPipe, TranslateModule, GlobalErrorComponent, AppLoadingSpinnerComponent]
