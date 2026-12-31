import { SelectorTextTracker } from './selector-syntax'

const combinators = new Set(['+', '>', '~'])

/**
 * Mapper class for mapping css selectors into sub selector chunks
 */
class SelectorToChunksMapper {
  private currentSelector = ''
  private readonly chunks: string[] = []
  private pseudoDepth = 0
  private readonly textTracker = new SelectorTextTracker()

  /**
   * Maps css selector to sub selector chunks
   */
  map(selectorText: string) {
    let i = 0
    while (i < selectorText.length) {
      i = this.mapCharacterAt(selectorText, i) + 1
    }
    return this.finishChunks()
  }

  /**
   * Maps the character at the index and returns the index of the last consumed character
   */
  private mapCharacterAt(selectorText: string, index: number) {
    const character = selectorText[index]
    if (this.textTracker.isText(character)) {
      this.currentSelector += character
      return index
    }
    if (combinators.has(character)) return this.mapCombinator(selectorText, index)

    switch (character) {
      case '(':
        this.pseudoDepth++
        break
      case ')':
        this.pseudoDepth--
        break
      case '#':
      case '.':
        this.splitBeforeClassOrId(selectorText[index - 1])
        break
      case ' ':
        this.splitBeforeSpace()
        break
    }
    this.currentSelector += character
    return index
  }

  private splitBeforeClassOrId(previousCharacter: string) {
    if (this.pseudoDepth > 0 || previousCharacter === ' ') return
    if (this.currentSelector) this.chunks.push(this.currentSelector)
  }

  private splitBeforeSpace() {
    if (this.pseudoDepth === 0) this.chunks.push(this.currentSelector)
  }

  private mapCombinator(selectorText: string, index: number) {
    if (selectorText[index - 1] === ' ') {
      this.currentSelector = this.chunks[this.chunks.length - 1] + ' '
    }
    this.currentSelector += selectorText[index] + ' '

    let lastSpaceIndex = index
    while (selectorText[lastSpaceIndex + 1] === ' ') lastSpaceIndex++
    return lastSpaceIndex
  }

  private finishChunks() {
    this.chunks.push(this.currentSelector)
    if (this.chunks[0] === '&') this.chunks.shift()
    return this.chunks
  }
}

/**
 * Maps css selector to sub selector chunks
 */
export function mapSelectorToChunks(selectorText: string) {
  return new SelectorToChunksMapper().map(selectorText)
}
