import { ThemeService } from '@onecx/angular-integration-interface'
import { OverrideType, Theme } from '@onecx/integration-interface'

import { applyThemeVariables } from './theme-variables.utils'

const themeService = { currentTheme$: { publish: vi.fn() } }
const applyTheme = (theme: Theme) => applyThemeVariables(themeService as unknown as ThemeService, theme)
const appendedOverrides = () =>
  Array.from(document.head.querySelectorAll('style[data-css-overrides]'), (style) => style.textContent)

beforeEach(() => vi.spyOn(console, 'log').mockImplementation(() => undefined))

afterEach(() => {
  document.head.querySelectorAll('style').forEach((style) => style.remove())
  document.documentElement.removeAttribute('style')
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

it('given a theme with properties, when applied, then it is published and exposed as CSS variables', async () => {
  const theme: Theme = { name: 'dark', properties: { general: { 'primary-color': '#000' } } }

  await applyTheme(theme)

  expect(themeService.currentTheme$.publish).toHaveBeenCalledWith(theme)
  expect(document.documentElement.style.getPropertyValue('--primary-color')).toBe('#000')
  expect(console.log).toHaveBeenCalledWith('🎨 Applying theme: dark')
})

it('given CSS and other overrides, when applied, then only non-empty CSS is appended', async () => {
  const overrides = [
    { type: OverrideType.CSS, value: 'body { color: red }' },
    { type: OverrideType.CSS, value: '' },
    { type: 'FONT' as OverrideType, value: 'ignored' }
  ]

  await applyTheme({ name: 'custom', overrides })

  expect(appendedOverrides()).toEqual(['body { color: red }'])
  const appended = document.head.querySelector('style[data-css-overrides]')
  expect(appended?.getAttribute('data-css-overrides')).toBe('')
  expect(appended?.getAttribute('data-marked-as-wrapped')).toBe('')
})

it('given a theme without properties and overrides, when applied, then no styles are added', async () => {
  await applyTheme({ name: 'plain' })

  expect(appendedOverrides()).toEqual([])
  expect(document.documentElement.getAttribute('style')).toBeNull()
})
