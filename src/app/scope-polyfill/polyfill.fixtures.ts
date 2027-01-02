import { FakeStyleSheet } from './cssom.fake'
import { rememberProperties } from './restore.fixtures'

/** The scope root selector the Shell generates for an application. */
export const scopeFrom = '[data-style-id="app"]:is([data-no-portal-layout-styles], [data-mfe-element])'
const scopeCondition = `(@scope(${scopeFrom}) to ([data-style-isolation]))`

/** Path of the first element inside the first element of the body. */
export const firstPath = ':root  > :nth-child(2)  > :nth-child(1)  > :nth-child(1) '
export const secondPath = ':root  > :nth-child(2)  > :nth-child(1)  > :nth-child(2) '

export function scopedCss(rules: string) {
  return `@supports ${scopeCondition} {${rules}}`
}

/** A sheet whose owner node reports it as its own sheet, as a style element in a browser does. */
export function createSheet(css: string) {
  const sheet = new FakeStyleSheet(css)
  Object.defineProperty(sheet.ownerNode, 'sheet', { get: () => sheet })
  return sheet
}

export function asStyleSheetList(...sheets: FakeStyleSheet[]) {
  return sheets as unknown as StyleSheetList
}

export function renderApp(content: string) {
  document.body.innerHTML = `<div data-style-id="app" data-mfe-element>${content}</div>`
  return document.body.firstElementChild as HTMLElement
}

export function flushObservers() {
  return new Promise((resolve) => setTimeout(resolve))
}

/** Remembers the DOM members the polyfill overrides. Returns a function that puts the original ones back. */
export function rememberDomMembers() {
  const restoreElement = rememberProperties(HTMLElement.prototype, ['appendChild', 'className', 'classList'])
  const restoreTokenList = rememberProperties(DOMTokenList.prototype, ['add', 'remove', 'replace', 'toggle'])
  return () => {
    restoreElement()
    restoreTokenList()
  }
}

/** Disconnects the observers created from now on, so none outlives its test. */
export function trackObservers() {
  const observe = MutationObserver.prototype.observe
  const observers: MutationObserver[] = []
  MutationObserver.prototype.observe = function (target: Node, options?: MutationObserverInit) {
    observers.push(this)
    observe.call(this, target, options)
  }
  return () => {
    observers.forEach((observer) => observer.disconnect())
    MutationObserver.prototype.observe = observe
  }
}

export const unselected = '.a:where(0) {color: red;}'
export const styled = `.a:where(${firstPath}) {color: red;}`

export function useSheets(...sheets: FakeStyleSheet[]) {
  vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(...sheets))
}
