import { inject, provideAppInitializer } from '@angular/core'
import { Router } from '@angular/router'
import { AppStateService, ThemeService } from '@onecx/angular-integration-interface'
import type { CurrentLocationTopic } from '@onecx/integration-interface'

import { applyThemeVariables } from '../initializers/theme-variables.utils'
import { urlChangeListenerInitializer } from '../initializers/url-change-listener.initializer'
import { workspaceConfigInitializer } from '../utils/workspace-config-initializer'

export function provideWorkspace(currentLocationTopic: CurrentLocationTopic) {
  return provideAppInitializer(() => {
    const themeService = inject(ThemeService)
    return workspaceConfigInitializer(
      urlChangeListenerInitializer(inject(Router), inject(AppStateService), currentLocationTopic),
      (theme) => applyThemeVariables(themeService, theme)
    )
  })
}
