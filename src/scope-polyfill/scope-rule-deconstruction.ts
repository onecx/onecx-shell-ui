import { normalize, findSupportsRule, matchScope, supportsConditionTextToScopeRuleText } from './utils'

/**
 * Deletes @supports rule from style sheet and reinserts rules at right position with matched scope as selector
 */
export function deconstructScopeRule(styleElement: HTMLStyleElement) {
  if (!styleElement.sheet) return

  const supportsRule = findSupportsRule(styleElement.sheet)
  if (!supportsRule) return

  // findSupportsRule only returns rules whose condition matches a scope
  const [, from] = matchScope(supportsConditionTextToScopeRuleText(supportsRule.conditionText)) as RegExpMatchArray
  if (!(styleElement as any).onecxOriginalCss) {
    return legacyDeconstructScopeRule(styleElement.sheet, supportsRule, from)
  }

  return originalCssBasedDeconstructScopeRule(styleElement, supportsRule, from)
}

/**
 * This function operates on the original css that was used to create the style element.
 * It replaces :root with & and wraps all rules with the selector coming from the @scope rule.
 * The rules that cannot be wrapped (e.g., CSSKeyFramesRule and CSSFontFaceRule) are reinserted as they are on the top of the style sheet.
 *
 * Its important that this function will create a new style sheet and remove the old one. Without that operation some style will not be applied correctly (e.g., border shorthand).
 * @param styleElement - HTMLStyleElement
 * @param supportsRule - CSSSupportsRule that contains the @scope rule
 * @param fromSelector - selector coming from the @scope rule (e.g., [data-style-id="shell-ui"])
 */
function originalCssBasedDeconstructScopeRule(
  styleElement: HTMLStyleElement,
  supportsRule: CSSSupportsRule,
  fromSelector: string
) {
  const originalCss = (styleElement as any).onecxOriginalCss as string

  // Construct new style element with available selector and original css with :root replaced with & and unwrappable rules extracted from supports rule to the top of the style sheet
  // Only the :root and html selectors, not names containing them like .html-content, xhtml or my-root
  // No lookbehind (Safari before 16.4 cannot parse it): a match with a captured preceding character is kept
  const actualCss = originalCss.replace(/(\\)?:root(?![\w-])|([\w.#\\-])?html(?![\w-])/g, (match, escape, prefix) =>
    escape || prefix ? match : '&'
  )
  const newStyleElement = document.createElement('style')
  const unwrappableRulesContent = Array.from(supportsRule.cssRules)
    .filter(isUnwrappableRule)
    .map((r) => r.cssText)
    .join('')
  const fromSelectorWithWhere = `:where(${fromSelector})`
  const newStyleContent = `${unwrappableRulesContent} ${fromSelectorWithWhere} {${actualCss}}`
  newStyleElement.appendChild(document.createTextNode(newStyleContent))

  // Remove old style element
  document.head.removeChild(styleElement)

  // Copy attributes from old style element to new one
  copyAttributes(styleElement, newStyleElement)
  // Insert new style element
  document.head.appendChild(newStyleElement)
}

function copyAttributes(source: Element, target: Element) {
  for (const { name, value } of Array.from(source.attributes)) {
    target.setAttribute(name, value)
  }
}

/**
 * This function operates on the CSSStyleSheet and deconstructs the @supports rule by deleting it and reinserting all rules inside the @supports rule.
 * Each rule that can be wrapped inside a selector (e.g., CSSStyleRule) is wrapped with the selector coming from the @scope rule.
 * @param sheet - CSSStyleSheet
 * @param supportsRule - CSSSupportsRule that contains the @scope rule
 * @param fromSelector - selector coming from the @scope rule (e.g., [data-style-id="shell-ui"])
 */
function legacyDeconstructScopeRule(sheet: CSSStyleSheet, supportsRule: CSSSupportsRule, fromSelector: string) {
  sheet.deleteRule(Array.from(sheet.cssRules).findIndex((rule) => rule === supportsRule))
  for (const rule of Array.from(supportsRule.cssRules)) {
    const index = sheet.cssRules.length <= 0 ? 0 : sheet.cssRules.length
    if (isWrappableRule(rule)) {
      const wrappedRuleText = rule.cssText.replace(/:scope/g, '&')
      const wrapped = `${normalize(fromSelector)} {${wrappedRuleText}}`
      sheet.insertRule(wrapped, index)
    } else {
      sheet.insertRule(rule.cssText, index)
    }
  }
}

export function deconstructExistingStyleSheets() {
  const styleNodes = document.head.querySelectorAll('style')
  styleNodes.forEach((style) => deconstructScopeRule(style))
}

/**
 * Returns true if css rule can be wrapped inside a selector (e.g. CSSKeyFramesRule and CSSFontFaceRule can not be nested inside a selector)
 */
function isWrappableRule(rule: CSSRule) {
  return !(rule instanceof CSSKeyframesRule || rule instanceof CSSFontFaceRule)
}

/**
 * Returns true if css rule can not be wrapped inside a selector (e.g. CSSKeyFramesRule and CSSFontFaceRule can not be nested inside a selector)
 */
function isUnwrappableRule(rule: CSSRule) {
  return !isWrappableRule(rule)
}
