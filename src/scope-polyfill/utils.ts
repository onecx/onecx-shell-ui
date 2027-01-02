import { OcxCSSStyleSheet } from './data'
import { mapSelectorToChunks } from './selector-chunks'
import { splitSelectorList } from './selector-syntax'

// Duplicate definitions for some constants because cannot import libs in polyfill
export const shellScopeId = 'shell-ui'

export const dataStyleIdKey = 'styleId'
export const dataMfeElementKey = 'mfeElement'
export const dataStyleIsolationKey = 'styleIsolation'
export const dataNoPortalLayoutStylesKey = 'noPortalLayoutStyles'
export const dataIntermediateStyleIdKey = 'intermediateStyleId'
export const dataIntermediateMfeElementKey = 'intermediateMfeElement'
export const dataIntermediateStyleIsolationKey = 'intermediateStyleIsolation'
export const dataIntermediateNoPortalLayoutStylesKey = 'intermediateNoPortalLayoutStyles'
export const dataStyleIdAttribute = 'data-style-id'
export const dataMfeElementAttribute = 'data-mfe-element'
export const dataStyleIsolationAttribute = 'data-style-isolation'
export const dataNoPortalLayoutStylesAttribute = 'data-no-portal-layout-styles'
export const dataIntermediateStyleIdAttribute = 'data-intermediate-style-id'
export const dataIntermediateMfeElementAttribute = 'data-intermediate-mfe-element'
export const dataIntermediateStyleIsolationAttribute = 'data-intermediate-style-isolation'
export const dataIntermediateNoPortalLayoutStylesAttribute = 'data-intermediate-no-portal-layout-styles'

export const portalLayoutStylesSheetId = `[${dataStyleIdAttribute}]:not([${dataNoPortalLayoutStylesAttribute}])`
export const dynamicPortalLayoutStylesSheetId = `body>:not([${dataNoPortalLayoutStylesAttribute}])`
export const shellStylesSheetId = `[${dataStyleIdAttribute}="${shellScopeId}"]`

const everythingNotACharacterOrNumberRegex = /[^a-zA-Z0-9-]/g
const pseudoElementsRegex = /::[a-zA-Z-]*[\s{:]?/g
/**
 * Returns if style sheet has a supports rule that stands for a scope
 */
export function containsSupportsRule(sheet: CSSStyleSheet) {
  return findSupportsRule(sheet) !== undefined
}

/**
 * Returns the first supports rule standing for a scope, ignoring ordinary ones
 */
export function findSupportsRule(sheet: CSSStyleSheet) {
  try {
    return Array.from(sheet.cssRules).find(isScopeSupportsRule)
  } catch (error) {
    // A sheet that does not let its rules be read, e.g. of another origin or still loading, cannot be scoped
    if (error instanceof DOMException) return undefined
    throw error
  }
}

function isScopeSupportsRule(rule: CSSRule): rule is CSSSupportsRule {
  return rule instanceof CSSSupportsRule && matchScope(rule.conditionText) !== null
}

/**
 * Returns if style sheet is a OneCX scoped style sheet
 */
export function isScopedStyleSheet(sheet: CSSStyleSheet): sheet is OcxCSSStyleSheet {
  return (sheet.ownerNode as any).ocxMatch !== undefined
}

/**
 * Finds a match for scope rule in a text.
 */
export function matchScope(content: string): RegExpMatchArray | null {
  const scopeRegex = /@scope\s*\((.*)\)\s*to\s*\((.*)\)/
  return scopeRegex.exec(content)
}

/**
 * Removes pseudo elements (without parameters) from a selector.
 *
 * Example: ".pi-chevron-right::before" -> ".pi-chevron-right"
 */
export function removePseudoElements(selectorText: string) {
  const matches = selectorText.match(pseudoElementsRegex)
  if (!matches) return selectorText

  let modifiedSelectorText = selectorText
  for (const match of matches) {
    const lastMatchChar = match[match.length - 1]
    modifiedSelectorText = modifiedSelectorText.replace(match, ' {:'.includes(lastMatchChar) ? lastMatchChar : '')
  }
  return modifiedSelectorText
}

/**
 * Appends a value to a selector before the first pseudo element.
 *
 * Example: ".pi::before" with value: ":where(:nth-child(1))" -> ".pi:where(:nth-child(1))::before"
 */
export function appendBeforeFirstPseudoElement(selectorText: string, valueToAppend: string): string {
  const pseudoElementIndex = selectorText.search(pseudoElementsRegex)
  if (pseudoElementIndex === -1) return `${selectorText}${valueToAppend}`

  return `${selectorText.substring(0, pseudoElementIndex)}${valueToAppend}${selectorText.substring(pseudoElementIndex, selectorText.length)}`
}

/**
 * Split selector into list of sub selectors.
 *
 * Example: ".pi, .pi .pi-chevron-right" -> [[".pi"], [".pi", ".pi pi-chevron-right"]]
 */
export function splitSelectorToSubSelectors(selectorText: string) {
  const uniqueSelectors = splitSelectorList(selectorText)
  const subSelectors: Array<Array<string>> = []
  for (const selector of uniqueSelectors) {
    const chunks = mapSelectorToChunks(selector)
    subSelectors.push(chunks)
  }
  return subSelectors
}

/**
 * Appends a value to each unique selector. Always appends before the first pseudo element.
 *
 * This is done because :where selector cannot be placed after pseudo elements like ::before because the selector is than invalid.
 *
 * Example: ".pi, .pi pi-chevron-right" with value: ":where(:nth-child(1))" -> ".pi:where(:nth-child(1)), .pi pi-chevron-right:where(:nth-child(1))"
 */
export function appendToUniqueSelectors(selectorText: string, valueToAppend: string) {
  return splitSelectorList(selectorText)
    .map((s) => appendBeforeFirstPseudoElement(s, valueToAppend))
    .join(',')
}

/**
 * Returns selector for all elements starting from root of the document using nth-child
 *
 * Example for first child of the root: ":root > :nth-child(1)"
 */
export function computeRootSelectorsForElements(elements: Array<Element>) {
  const selectors = []
  for (const element of elements) {
    const selector = computeRootSelectorForElement(element)
    selectors.push(`:root ${selector}`)
  }
  return selectors
}

/**
 * Remove white spaces, new lines, etc. from a string
 */
export function normalize(str: string): string {
  const newLineRegexGlobal = /\s/g
  return str.replace(newLineRegexGlobal, '')
}

/**
 * Map HTMLElement node to css selector based on the node dataset attributes.
 *
 * Returns:
 * - dynamic portal layout style selector for node with no information
 * - shell style selectors if node was in shell's scope
 * - portal layout styles selector if node was in app scope that needs portal layout styles
 * - found scope selector if node was in app scope that does not need portal layout styles
 */
export function nodeToStyleIdSelectors(node: HTMLElement) {
  const styleId = node.dataset[dataStyleIdKey]
  const noPortalLayoutStyles = node.dataset[dataNoPortalLayoutStylesKey] === ''

  // Node without styleId means it must have been added dynamically
  if (!styleId) {
    return [dynamicPortalLayoutStylesSheetId]
  }

  if (styleId === shellScopeId) {
    return [
      `[${dataStyleIdAttribute}="${shellScopeId}"]`,
      `[${dataStyleIdAttribute}="${shellScopeId}"][${dataNoPortalLayoutStylesAttribute}]`
    ]
  }

  const appStyles = `[${dataStyleIdAttribute}="${styleId}"]:is([${dataNoPortalLayoutStylesAttribute}], [${dataMfeElementAttribute}])`
  const primengAppStyles = `[${dataStyleIdAttribute}="${styleId}"][${dataNoPortalLayoutStylesAttribute}]`

  // The shell scopes the styles it wraps for an application by the style id alone
  const wrappedAppStyles = `[${dataStyleIdAttribute}="${styleId}"]`

  return [wrappedAppStyles, appStyles, noPortalLayoutStyles ? primengAppStyles : portalLayoutStylesSheetId]
}

/**
 * Map scope css rule from section to a unique style scope id
 */
export function scopeFromToUniqueId(from: string) {
  if (from === portalLayoutStylesSheetId) {
    return 'portal-layout-styles'
  } else if (from === dynamicPortalLayoutStylesSheetId) {
    return 'dynamic-portal-layout-styles'
  }

  const styleIdMatch = /\[data-style-id="([^"]+)"/.exec(from)
  return styleIdMatch ? styleIdMatch[1].replace(everythingNotACharacterOrNumberRegex, '-') : ''
}

/**
 * Returns selector for element starting from root of the document using nth-child
 *
 * Example for first child of the root: " > :nth-child(1)"
 */
function computeRootSelectorForElement(element: Element) {
  let currentElement: Element | null = element
  let selector = ''
  while (currentElement && currentElement !== document.body.parentElement) {
    const parent: Element | null = currentElement.parentElement
    const index = parent ? Array.prototype.indexOf.call(parent.children, currentElement) : -1
    selector = ` > :nth-child(${index + 1}) ${selector}`
    currentElement = currentElement.parentElement
  }
  return selector
}

export function supportsConditionTextToScopeRuleText(conditionText: string) {
  // Removing braces from condition since its always wrapped with braces e.g., coditionText = (@scope(...))
  return conditionText.slice(1, -1)
}
