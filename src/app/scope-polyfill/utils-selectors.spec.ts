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
      ['a closing brace inside a string', '[data-x=")"] .b', [['[data-x=")"]', '[data-x=")"] .b']]],
      ['a dot inside an attribute value', 'a[href$=".pdf"]', [['a[href$=".pdf"]']]],
      ['a hash inside an attribute value', 'a[href^="#"]', [['a[href^="#"]']]],
      ['a space inside an attribute value', '[class*=" pi-"]', [['[class*=" pi-"]']]],
      ['an attribute word operator', '[class~="x"]', [['[class~="x"]']]],
      [
        'combinators inside an unquoted attribute value',
        '[data-x=a\\.b] > p',
        [['[data-x=a\\.b]', '[data-x=a\\.b] > p']]
      ],
      ['an attribute selector after a class', '.x [y="+ >"]', [['.x', '.x [y="+ >"]']]],
      ['a quote of the other kind inside a string', '[a="\'] .b"] .c', [['[a="\'] .b"]', '[a="\'] .b"] .c']]],
      ['an escaped quote inside a string', '[a="\\"] .b"] .c', [['[a="\\"] .b"]', '[a="\\"] .b"] .c']]],
      ['escaped special characters in a class', '.w-\\[10px\\] .b', [['.w-\\[10px\\]', '.w-\\[10px\\] .b']]],
      [
        'commas inside a functional pseudo class',
        ':is(:lang(ar), :lang(yi)) .a, .b',
        [[':is(:lang(ar), :lang(yi))', ':is(:lang(ar), :lang(yi)) .a'], ['.b']]
      ],
      ['a comma inside an attribute value', '[a="1,2"], .b', [['[a="1,2"]'], ['.b']]],
      ['a parenthesis inside an attribute value', '[a="("], .b', [['[a="("]'], ['.b']]],
      ['a bracket inside a single quoted value', "[a=']'] .c", [["[a=']']", "[a=']'] .c"]]],
      ['a parenthesis inside a single quoted value', ":lang('('), .b", [[":lang('(')"], ['.b']]],
      ['an escaped backslash before a class', '.a\\\\ .b', [['.a\\\\', '.a\\\\ .b']]]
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
      ['a pseudo element before a block', 'a::before {', 'a {'],
      ['a trailing pseudo element of an element', 'a::before', 'a'],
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

    it.each([
      [':is(.a, .b)', ':is(.a, .b):where(x)'],
      ['[a="1,2"]', '[a="1,2"]:where(x)'],
      ['.a\\,b', '.a\\,b:where(x)']
    ])('given %s with a nested comma, when appending, then appends once', (selector, expected) => {
      expect(appendToUniqueSelectors(selector, ':where(x)')).toBe(expected)
    })
  })
})
