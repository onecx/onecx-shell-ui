import { MutationData, OcxCSSStyleSheet, SelectorPresenceMap } from './data'
import { appendToUniqueSelectors, computeRootSelectorsForElements, splitSelectorToSubSelectors } from './utils'

export interface ScopedSheetUpdateContext {
  sheet: OcxCSSStyleSheet
  fromNodes: Element[]
  mutationData: MutationData
  cachedSelectors: SelectorPresenceMap
}

/**
 * Updates the selectors of the rules of a single scoped style sheet.
 */
export class ScopedSheetUpdate {
  constructor(private readonly context: ScopedSheetUpdateContext) {}

  updateRule(cssRule: CSSRule) {
    if (cssRule instanceof CSSLayerBlockRule || cssRule instanceof CSSMediaRule) {
      this.updateChildren(cssRule)
    } else if (cssRule instanceof CSSStyleRule) {
      this.updateStyleRule(cssRule as CSSStyleRule & CSSGroupingRule)
    }
  }

  private updateChildren(cssRule: CSSGroupingRule) {
    for (const child of Array.from(cssRule.cssRules)) {
      this.updateRule(child)
    }
  }

  /**
   * Validate if rule requires an update. If yes then find all elements in the scope that match the rule's selector and update the selector
   */
  private updateStyleRule(cssRule: CSSStyleRule & CSSGroupingRule) {
    const originalQuerySelectorText = (cssRule as any).ocxQuerySelectorText
    if (originalQuerySelectorText === undefined) return
    // Special case for styles that have to be applied for the @scope root
    if (originalQuerySelectorText === ':scope') {
      this.updateScopeSelector(cssRule)
      return
    }

    if (this.context.mutationData.skipMutationCheck || this.doesRuleRequireUpdate(originalQuerySelectorText)) {
      this.updateElementsMatchingSelectorsInScope(cssRule)
      this.updateChildren(cssRule)
    }
  }

  private updateScopeSelector(cssRule: CSSStyleRule & CSSGroupingRule) {
    // :scope selector has to be replaced with the selection of found @scope root elements
    // e.g., :scope {} -> :where(:nth-child(1) > :nth-child(2)) {}
    // Without a root the rule must match nothing: an empty selector is ignored and would keep the previous one
    const rootSelectors = computeRootSelectorsForElements(this.context.fromNodes).join(', ')
    cssRule.selectorText = rootSelectors || ':scope:where(0)'
    this.updateChildren(cssRule)
  }

  // If any subselector is fully matched the rule has to be updated
  private doesRuleRequireUpdate(selectorText: string): boolean {
    const subSelectorsList = splitSelectorToSubSelectors(selectorText)
    return subSelectorsList.some((subSelectorList) =>
      subSelectorList.every((subSelector) => this.isSubSelectorApplicable(subSelector))
    )
  }

  private isSubSelectorApplicable(subSelector: string): boolean {
    const { cachedSelectors, mutationData } = this.context
    let isApplicable = cachedSelectors.get(subSelector)
    if (isApplicable === undefined) {
      isApplicable =
        mutationData.mutatedElements.length === 0
          ? true
          : mutationData.mutatedElements.some((element) => element.querySelector(subSelector) !== null)
      cachedSelectors.set(subSelector, isApplicable)
    }
    return isApplicable
  }

  // Find all elements matching the selector in scope and replace rule selector
  private updateElementsMatchingSelectorsInScope(cssStyleRule: CSSStyleRule) {
    const originalQuerySelectorText = (cssStyleRule as any).ocxQuerySelectorText
    const originalSelectorText = (cssStyleRule as any).ocxSelectorText
    const { fromNodes, sheet } = this.context
    const { ocxTo } = sheet.ownerNode
    const elementsMatchingSelector = fromNodes
      .flatMap((from) =>
        Array.from(from.querySelectorAll(`:is(${originalQuerySelectorText}):not(:scope :is(${ocxTo}) *)`))
      )
      // As in native @scope the limit is exclusive, unless the element is the root of a scope of its own
      .filter((element) => fromNodes.includes(element) || !element.matches(ocxTo))
    const elementsRootSelectors = computeRootSelectorsForElements(elementsMatchingSelector)
    const whereSelector = elementsRootSelectors.length > 0 ? elementsRootSelectors.join(', ') : '0'
    cssStyleRule.selectorText = appendToUniqueSelectors(originalSelectorText, `:where(${whereSelector})`)
  }
}
