/** The empty selection the polyfill appends to a selector, as written or as a browser serializes it. */
const emptySelection = /:where\(0?\)/g
// No lookbehind: Safari before 16.4 cannot parse it. The first group holds the character before the empty selection
const standaloneEmptySelection = /(^|[\s+>~,]):where\(0?\)/g

/**
 * Removes the empty selection appended by the polyfill from a scoped selector. A :where(...) of the author stays.
 * An empty selection that stands on its own is replaced with the universal selector.
 */
export function constructOriginalSelector(selectorText: string) {
  return selectorText.replace(standaloneEmptySelection, '$1*').replace(emptySelection, '')
}
