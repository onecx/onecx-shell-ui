import {
  appendBeforeFirstPseudoElement,
  appendToUniqueSelectors,
  removePseudoElements,
  splitSelectorToSubSelectors
} from '../../scope-polyfill/utils'

describe('scope polyfill selector utils', () => {
  describe('splitSelectorToSubSelectors', () => {
    it.each([
      ['a class', '.pi', [['.pi']]],
      ['a selector list', '.pi, .pi .icon', [['.pi'], ['.pi', '.pi .icon']]],
      ['compound classes', '.a.b', [['.a', '.a.b']]],
      ['an id after an element', 'div#main', [['div', 'div#main']]],
      ['a child combinator', '.a > .b', [['.a', '.a > .b']]],
      ['a sibling combinator', '.a + .b', [['.a', '.a + .b']]],
      ['a general sibling combinator', '.a ~ .b', [['.a', '.a ~ .b']]],
      ['extra spaces after a combinator', '.a >   .b', [['.a', '.a > .b']]],
      ['a functional pseudo class', '.a:not(.b .c)', [['.a:not(.b .c)']]],
      ['nested parentheses', '.a:not(:is(.b) .c) .d', [['.a:not(:is(.b) .c)', '.a:not(:is(.b) .c) .d']]],
      ['a leading nesting selector', '& .a', [['& .a']]],
      ['a closing brace inside a string', '[data-x=")"] .b', [['[data-x=")"]', '[data-x=")"] .b']]]
    ])('given %s, when split, then returns its sub selectors', (_name, selector, expected) => {
      expect(splitSelectorToSubSelectors(selector)).toEqual(expected)
    })
  })

  describe('splitSelectorToSubSelectors without spaces around a combinator', () => {
    afterEach(() => {
      document.body.innerHTML = ''
    })

    it.each(['div>span', 'i+span', 'i~span'])(
      'given %s, when split, then the last one selects the span',
      (selector) => {
        document.body.innerHTML = '<div><i></i><span></span></div>'

        const [subSelectors] = splitSelectorToSubSelectors(selector)

        expect(document.querySelector(subSelectors.at(-1) as string)).toBe(document.querySelector('span'))
      }
    )
  })

  describe('removePseudoElements', () => {
    it.each([
      ['no pseudo element', '.a:hover', '.a:hover'],
      ['a trailing pseudo element', '.icon-right::before', '.icon-right'],
      ['several pseudo elements', '.a::before, .b::after', '.a, .b'],
      ['a hyphenated pseudo element', '.a::-webkit-scrollbar', '.a'],
      ['a pseudo class after a pseudo element', '.a::before:hover', '.a:hover'],
      ['a hyphenated pseudo element in a list', '.a::first-line, .b', '.a, .b']
    ])('given %s, when removed, then returns the remaining selector', (_name, selector, expected) => {
      expect(removePseudoElements(selector)).toBe(expected)
    })
  })

  describe('removePseudoElements with trailing white space', () => {
    it('given a pseudo element followed by a space, when removed, then returns the element selector', () => {
      expect(removePseudoElements('.a::before ').trim()).toBe('.a')
    })
  })

  describe('appendBeforeFirstPseudoElement', () => {
    it('given no pseudo element, when appending, then appends at the end', () => {
      expect(appendBeforeFirstPseudoElement('.pi', ':where(.x)')).toBe('.pi:where(.x)')
    })

    it('given pseudo elements, when appending, then inserts before the first one', () => {
      expect(appendBeforeFirstPseudoElement('.pi::before::marker', ':where(.x)')).toBe('.pi:where(.x)::before::marker')
    })
  })

  describe('appendToUniqueSelectors', () => {
    it('given a selector list, when appending, then appends to every trimmed selector', () => {
      expect(appendToUniqueSelectors('.a::before , .b', ':where(0)')).toBe('.a:where(0)::before,.b:where(0)')
    })
  })
})
