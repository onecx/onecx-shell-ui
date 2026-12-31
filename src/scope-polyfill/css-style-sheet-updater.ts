import { MutationData, OcxCSSStyleSheet, SelectorPresenceMap } from './data'
import {
  appendToUniqueSelectors,
  findSupportsRule,
  matchScope,
  normalize,
  removePseudoElements,
  scopeFromToUniqueId,
  supportsConditionTextToScopeRuleText
} from './utils'
import { collectKeyframesNames, renameAnimationReferences } from './keyframes'
import { constructOriginalSelector } from './original-selector'
import { ScopedSheetUpdate } from './scoped-sheet-update'

export class CssStyleSheetHandler {
  //-------------------------Scope sheet creation-------------------------
  /**
   * Transforms style sheet to scoped style sheet that implements the OcxCSSStyleSheet interface.
   */
  static changeToScopedSheet(sheetWithSupportsRule: CSSStyleSheet) {
    const supportsRule = findSupportsRule(sheetWithSupportsRule)
    if (!supportsRule) {
      console.warn('Expected style sheet with supports rule, but received one without any.')
      return
    }

    // findSupportsRule only returns rules whose condition matches a scope
    const [match, from, to] = matchScope(
      supportsConditionTextToScopeRuleText(supportsRule.conditionText)
    ) as RegExpMatchArray
    // Save data about the scope so we can access it later and not recompute
    // Save data about the scope so we can access it later and not recompute
    // @typescript-eslint/no-extra-semi
    ;(sheetWithSupportsRule as OcxCSSStyleSheet).ownerNode.ocxMatch = normalize(match)
    ;(sheetWithSupportsRule as OcxCSSStyleSheet).ownerNode.ocxFrom = normalize(from)
    ;(sheetWithSupportsRule as OcxCSSStyleSheet).ownerNode.ocxTo = normalize(to)
    ;(sheetWithSupportsRule as OcxCSSStyleSheet).ownerNode.ocxScopeUniqueId = scopeFromToUniqueId(normalize(from))
    // All names are known before the first rule is converted, so earlier rules can refer to later keyframes
    ;(sheetWithSupportsRule as OcxCSSStyleSheet).ownerNode.ocxKeyFrames = collectKeyframesNames(supportsRule.cssRules)

    this.moveSupportsRulesToTopLevelAndApplyInitialScope(sheetWithSupportsRule as OcxCSSStyleSheet, supportsRule)
  }

  /**
   * Deconstructs supports css rule so every scoped rule is available in the browser in a scoped manner initially with references to 0 elements.
   */
  private static moveSupportsRulesToTopLevelAndApplyInitialScope(
    sheet: OcxCSSStyleSheet,
    supportsRule: CSSSupportsRule
  ) {
    sheet.deleteRule(Array.from(sheet.cssRules).findIndex((rule) => rule === supportsRule))
    for (const supportsChildRule of Array.from(supportsRule.cssRules)) {
      sheet.insertRule(
        this.createSheetDefaultRuleText(supportsChildRule, sheet),
        sheet.cssRules.length <= 0 ? 0 : sheet.cssRules.length
      )
    }

    // Save the original selector data for making updates
    for (const rule of Array.from(sheet.cssRules)) {
      this.setOcxSelectorText(rule)
    }
  }

  private static createSheetDefaultRuleText(rule: CSSRule, sheet: OcxCSSStyleSheet) {
    if (rule instanceof CSSLayerBlockRule) {
      return this.createSheetDefaultLayerRuleText(rule, sheet)
    } else if (rule instanceof CSSMediaRule) {
      return this.createSheetDefaultMediaRuleText(rule, sheet)
    } else if (rule instanceof CSSKeyframesRule) {
      return this.createSheetDefaultKeyframesRuleText(rule, sheet)
    } else if ((rule as any).selectorText === undefined) {
      // Fallback to all Rules that are not covered
      return rule.cssText
    }

    return this.createSheetDefaultStyleRuleText(rule as CSSStyleRule & CSSGroupingRule, sheet)
  }

  private static createSheetDefaultLayerRuleText(rule: CSSLayerBlockRule, sheet: OcxCSSStyleSheet) {
    let layerCss = ''
    for (const layerChildRule of Array.from(rule.cssRules)) {
      const ruleText = this.createSheetDefaultRuleText(layerChildRule, sheet)
      layerCss = `${layerCss}${ruleText}`
    }
    return `@layer ${rule.name} {${layerCss}}`
  }

  private static createSheetDefaultMediaRuleText(rule: CSSMediaRule, sheet: OcxCSSStyleSheet) {
    let mediaCss = ''
    for (const mediaChildRule of Array.from(rule.cssRules)) {
      const ruleText = this.createSheetDefaultRuleText(mediaChildRule, sheet)
      mediaCss = `${mediaCss}${ruleText}`
    }
    return `@media ${rule.conditionText} {${mediaCss}}`
  }

  private static createSheetDefaultKeyframesRuleText(rule: CSSKeyframesRule, sheet: OcxCSSStyleSheet) {
    // Search for the name after the at-keyword, which a short name would otherwise match
    const nameStart = rule.cssText.indexOf(' ')
    const scopedName = this.applyScopeUniqueId(rule.name, sheet)
    return rule.cssText.slice(0, nameStart) + rule.cssText.slice(nameStart).replace(rule.name, scopedName)
  }

  private static createSheetDefaultStyleRuleText(rule: CSSStyleRule & CSSGroupingRule, sheet: OcxCSSStyleSheet) {
    let childrenCss = ''
    for (const styleChildRule of Array.from(rule.cssRules).filter((rule) => rule.cssText)) {
      const ruleText = this.createSheetDefaultRuleText(styleChildRule, sheet)
      childrenCss = `${childrenCss}${ruleText}`
    }
    return this.constructStyleRuleText(rule, childrenCss, sheet)
  }

  private static constructStyleRuleText(rule: CSSStyleRule, childrenCss: string, sheet: OcxCSSStyleSheet) {
    if (childrenCss) {
      const ruleStyleText = this.applyAnimationChangesToCssText(rule.style.cssText, sheet)
      return `${this.constructDefaultSelector(rule)} {${ruleStyleText}${childrenCss}}`
    }

    const updatedRuleText = rule.cssText.replace(rule.selectorText, this.constructDefaultSelector(rule))
    return this.applyAnimationChangesToCssText(updatedRuleText, sheet)
  }

  private static constructDefaultSelector(rule: CSSStyleRule) {
    if (rule.selectorText === ':scope') return `${rule.selectorText}:where(0)`
    return appendToUniqueSelectors(rule.selectorText, ':where(0)')
  }

  private static applyAnimationChangesToCssText(cssText: string, sheet: OcxCSSStyleSheet) {
    return renameAnimationReferences(cssText, sheet.ownerNode.ocxKeyFrames, (name) =>
      this.applyScopeUniqueId(name, sheet)
    )
  }

  private static applyScopeUniqueId(text: string, sheet: OcxCSSStyleSheet) {
    return `${text}-${sheet.ownerNode.ocxScopeUniqueId}`
  }

  private static setOcxSelectorText(rule: CSSRule) {
    const ruleSelectorText = (rule as any).selectorText
    // A rule that was processed before keeps its original: its selector may hold element paths by now
    if (ruleSelectorText && (rule as any).ocxSelectorText === undefined) {
      const selectorText = constructOriginalSelector(ruleSelectorText)
      ;(rule as any).ocxSelectorText = selectorText
      ;(rule as any).ocxQuerySelectorText = removePseudoElements(selectorText)
    }
    for (const child of (rule as any).cssRules ?? []) {
      this.setOcxSelectorText(child)
    }
  }
  //-------------------------Scope sheet creation-------------------------

  //-------------------------Scope sheet update-------------------------
  static updateScopedSheet(sheet: OcxCSSStyleSheet, mutationData: MutationData, cachedSelectors: SelectorPresenceMap) {
    const nodesMatchingFromSelector = Array.from(document.querySelectorAll(normalize(sheet.ownerNode.ocxFrom)))

    const update = new ScopedSheetUpdate({ sheet, fromNodes: nodesMatchingFromSelector, mutationData, cachedSelectors })
    for (const cssRule of Array.from(sheet.cssRules)) {
      update.updateRule(cssRule)
    }

    // Mark sheet as updated by polyfill
    sheet.ownerNode.dataset['adaptedByPolyfillInMemory'] = ''
  }
  //-------------------------Scope sheet update-------------------------
}
