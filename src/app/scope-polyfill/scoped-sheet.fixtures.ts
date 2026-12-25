import { CssStyleSheetHandler } from 'src/scope-polyfill/css-style-sheet-updater'
import { OcxCSSStyleSheet, SelectorPresenceMap } from 'src/scope-polyfill/data'
import { FakeStyleSheet } from './cssom.fake'

export const scopeCondition = '(@scope([data-style-id="app"]) to ([data-style-isolation]))'

export function scopedCss(rules: string) {
  return `@supports ${scopeCondition} {${rules}}`
}

export function asSheet(sheet: FakeStyleSheet) {
  return sheet as unknown as OcxCSSStyleSheet
}

export function createScopedSheet(rules: string) {
  const sheet = new FakeStyleSheet(scopedCss(rules))
  CssStyleSheetHandler.changeToScopedSheet(asSheet(sheet))
  return sheet
}

export function updateSheet(
  sheet: FakeStyleSheet,
  mutatedElements: Element[] = [],
  cache: SelectorPresenceMap = new Map()
) {
  const mutationData = { mutatedElements, skipMutationCheck: mutatedElements.length === 0 }
  CssStyleSheetHandler.updateScopedSheet(asSheet(sheet), mutationData, cache)
}
