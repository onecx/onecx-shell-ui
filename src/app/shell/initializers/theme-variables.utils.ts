import type { ThemeService } from '@onecx/angular-integration-interface'
import { OverrideType, Theme } from '@onecx/integration-interface'

import { MARKED_AS_WRAPPED } from '../utils/styles/shared-styles-host-overwrites.utils'

function applyThemeProperties(properties: NonNullable<Theme['properties']>) {
  for (const group of Object.values(properties)) {
    for (const [key, value] of Object.entries(group)) {
      document.documentElement.style.setProperty(`--${key}`, value)
    }
  }
}

function appendCssOverride(css: string) {
  const element = document.createElement('style')
  element.dataset['cssOverrides'] = ''
  element.dataset[MARKED_AS_WRAPPED] = ''
  element.append(css)
  document.head.appendChild(element)
}

export async function applyThemeVariables(themeService: ThemeService, theme: Theme): Promise<void> {
  console.log(`🎨 Applying theme: ${theme.name}`)
  await themeService.currentTheme$.publish(theme)
  if (theme.properties) applyThemeProperties(theme.properties)
  for (const { type, value } of theme.overrides ?? []) {
    if (type === OverrideType.CSS && value) appendCssOverride(value)
  }
}
