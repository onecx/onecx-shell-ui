const whereOpening = ':where('
const combinatorCharacters = [' ', '+', '>', '~']
const parenthesisDepthChange: Record<string, number> = { '(': 1, ')': -1 }

/**
 * Parses a scoped selector and removes any scoping, i.e., every :where(...) part.
 * A :where(...) that stands on its own is replaced with the universal selector.
 */
export function constructOriginalSelector(selectorText: string) {
  if (selectorText === '') return ''

  let result = ''
  let depth = 0
  let i = 0
  while (i < selectorText.length) {
    if (selectorText.startsWith(whereOpening, i)) {
      if (startsCompoundSelector(selectorText, i)) result += '*'
      depth++
      i += whereOpening.length - 1
    } else if (depth > 0) {
      depth += parenthesisDepthChange[selectorText[i]] ?? 0
    } else {
      result += selectorText[i]
    }
    i++
  }
  return result === '' ? '*' : result
}

function startsCompoundSelector(selectorText: string, index: number) {
  return index === 0 || combinatorCharacters.includes(selectorText[index - 1])
}
