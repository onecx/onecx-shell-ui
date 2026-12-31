import {
  computeRootSelectorsForElements,
  containsSupportsRule,
  findSupportsRule,
  isScopedStyleSheet
} from '../../scope-polyfill/utils'
import { mutationListToUniqueNodes } from '../../scope-polyfill/mutation-nodes'
import { recordMutations } from './mutation-records.fixtures'

class SupportsRuleFake {
  constructor(readonly conditionText = '(@scope(.a) to (.b))') {}
}

function sheetWith(...cssRules: object[]): CSSStyleSheet {
  return { cssRules } as unknown as CSSStyleSheet
}

function containerWithChild() {
  const container = document.createElement('div')
  const child = document.createElement('span')
  container.appendChild(child)
  document.body.appendChild(container)
  return { container, child }
}

describe('scope polyfill DOM utils', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  describe('supports rules', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'CSSSupportsRule')

    beforeAll(() => {
      Object.defineProperty(globalThis, 'CSSSupportsRule', { value: SupportsRuleFake, configurable: true })
    })

    afterAll(() => {
      Reflect.deleteProperty(globalThis, 'CSSSupportsRule')
      if (original) Object.defineProperty(globalThis, 'CSSSupportsRule', original)
    })

    it('given a sheet with a supports rule, when searched, then finds it', () => {
      const rule = new SupportsRuleFake()
      const sheet = sheetWith({}, rule)

      expect(containsSupportsRule(sheet)).toBe(true)
      expect(findSupportsRule(sheet)).toBe(rule)
    })

    it('given a supports rule without a scope, when searched, then finds nothing', () => {
      const sheet = sheetWith(new SupportsRuleFake('(display: grid)'))

      expect(containsSupportsRule(sheet)).toBe(false)
    })

    it('given a sheet without a supports rule, when searched, then finds nothing', () => {
      const sheet = sheetWith({})

      expect(containsSupportsRule(sheet)).toBe(false)
      expect(findSupportsRule(sheet)).toBeUndefined()
    })
  })

  describe('isScopedStyleSheet', () => {
    it('given an owner node with a match, when checked, then it is scoped', () => {
      expect(isScopedStyleSheet({ ownerNode: { ocxMatch: '' } } as unknown as CSSStyleSheet)).toBe(true)
    })

    it('given an owner node without a match, when checked, then it is not scoped', () => {
      expect(isScopedStyleSheet({ ownerNode: {} } as unknown as CSSStyleSheet)).toBe(false)
    })
  })

  describe('mutationListToUniqueNodes', () => {
    it('given a node added and one removed, when mapped, then returns the parent and the removed node', () => {
      const { container, child } = containerWithChild()
      const added = document.createElement('b')

      child.replaceChildren(added)

      const replaced = recordMutations(child, () => child.replaceChildren(document.createElement('i')))

      expect(mutationListToUniqueNodes(replaced)).toEqual([container, added])
    })

    it('given repeated attribute changes, when mapped, then returns the parent once', () => {
      const { container, child } = containerWithChild()
      const records = recordMutations(container, () => {
        child.setAttribute('a', '1')
        child.setAttribute('b', '2')
      })

      expect(mutationListToUniqueNodes(records)).toEqual([container])
    })

    it('given an attribute change on a node without parent, when mapped, then returns the node', () => {
      const detached = document.createElement('div')
      const records = recordMutations(detached, () => detached.setAttribute('a', '1'))

      expect(mutationListToUniqueNodes(records)).toEqual([detached])
    })

    it('given elements added to and removed from the body, when mapped, then returns those elements', () => {
      const added = document.createElement('p')
      const records = recordMutations(document.body, () => {
        document.body.append(added, 'text')
        added.remove()
      })

      expect(mutationListToUniqueNodes(records)).toEqual([added])
    })

    it('given a node added below the body, when mapped, then returns the parent of the target', () => {
      const { child } = containerWithChild()
      const records = recordMutations(child, () => child.appendChild(document.createElement('b')))

      expect(mutationListToUniqueNodes(records)).toEqual([child.parentElement])
    })

    it('given only a text removed below the body, when mapped, then returns nothing', () => {
      const { child } = containerWithChild()
      child.append('text')
      const records = recordMutations(child, () => child.firstChild?.remove())

      expect(mutationListToUniqueNodes(records)).toEqual([])
    })

    it('given a node added to a document fragment, when mapped, then returns nothing', () => {
      const fragment = document.createDocumentFragment()
      const records = recordMutations(fragment, () => fragment.append('text'))

      expect(mutationListToUniqueNodes(records)).toEqual([])
    })

    it('given an element removed below the body, when mapped, then returns it and the surrounding node', () => {
      const { container, child } = containerWithChild()
      const records = recordMutations(container, () => child.remove())

      expect(mutationListToUniqueNodes(records)).toEqual([document.body, child])
    })
  })

  describe('computeRootSelectorsForElements', () => {
    it('given nested elements, when computed, then each selector points back to its element', () => {
      const { container, child } = containerWithChild()

      const selectors = computeRootSelectorsForElements([container, child])

      expect(selectors.map((selector) => document.querySelector(selector))).toEqual([container, child])
    })

    it('given an element outside the document, when computed, then its selector matches nothing', () => {
      const [selector] = computeRootSelectorsForElements([document.createElement('div')])

      expect(document.querySelector(selector)).toBeNull()
    })
  })
})
