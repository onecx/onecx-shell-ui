const parenthesisDepthChange: Record<string, number> = { '(': 1, ')': -1 }

/**
 * Reads a selector character by character and tells which characters are only text:
 * quoted strings, attribute selectors and escaped characters.
 */
export class SelectorTextTracker {
  private quote = ''
  private escaped = false
  private bracketDepth = 0

  /**
   * Returns true if the next character has no syntactic meaning
   */
  isText(character: string): boolean {
    // A backslash escapes the next character, unless it is escaped itself
    if (this.escaped || character === '\\') {
      this.escaped = !this.escaped
      return true
    }
    if (this.quote) {
      if (character === this.quote) this.quote = ''
      return true
    }
    return this.isTextOutsideString(character)
  }

  private isTextOutsideString(character: string) {
    if (character === '"' || character === "'") this.quote = character
    else if (character === '[') this.bracketDepth++
    else if (character === ']') this.bracketDepth--
    return this.bracketDepth > 0
  }
}

/**
 * Splits a selector list at its top-level commas, i.e., not inside parentheses, brackets or quotes
 */
export function splitSelectorList(selectorText: string) {
  const tracker = new SelectorTextTracker()
  const selectors = ['']
  let depth = 0
  for (const character of selectorText) {
    const isText = tracker.isText(character)
    if (!isText) depth += parenthesisDepthChange[character] ?? 0
    if (!isText && depth <= 0 && character === ',') selectors.push('')
    else selectors[selectors.length - 1] += character
  }
  return selectors.map((selector) => selector.trim())
}
