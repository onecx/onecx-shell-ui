import { CssStyleSheetHandler } from 'src/scope-polyfill/css-style-sheet-updater'
import { MutationData, OcxCSSStyleSheet, SelectorPresenceMap } from 'src/scope-polyfill/data'
import { FakeStyleSheet } from './cssom.fake'

/** Path of the first element inside the application rendered by `renderApp`. */
export const firstChild = ':root  > :nth-child(2)  > :nth-child(1)  > :nth-child(1) '

export function renderApp(content: string) {
  document.body.innerHTML = `<div data-style-id="app">${content}</div>`
  return document.body.firstElementChild as Element
}

const scopeCondition = '(@scope([data-style-id="app"]) to ([data-style-isolation]))'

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

export function checkedMutation(...mutatedElements: Element[]): MutationData {
  return { mutatedElements, skipMutationCheck: false }
}

export function uncheckedMutation(...mutatedElements: Element[]): MutationData {
  return { mutatedElements, skipMutationCheck: true }
}

export function updateSheet(
  sheet: FakeStyleSheet,
  mutationData = uncheckedMutation(),
  cache: SelectorPresenceMap = new Map()
) {
  CssStyleSheetHandler.updateScopedSheet(asSheet(sheet), mutationData, cache)
}
