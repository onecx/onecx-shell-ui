import {
  animationNameValueRegex,
  dynamicPortalLayoutStylesSheetId,
  matchScope,
  nodeToStyleIdSelectors,
  normalize,
  portalLayoutStylesSheetId,
  scopeFromToUniqueId,
  shellStylesSheetId,
  supportsConditionTextToScopeRuleText
} from '../../scope-polyfill/utils'

function styleNode(attributes: Record<string, string>): HTMLElement {
  const node = document.createElement('style')
  Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, value))
  return node
}

describe('scope polyfill scope utils', () => {
  describe('matchScope', () => {
    it('given a scope rule, when matched, then captures the from and to selectors', () => {
      const match = matchScope('@scope([data-style-id="a"]) to ([data-style-isolation])')

      expect(match?.slice(1)).toEqual(['[data-style-id="a"]', '[data-style-isolation]'])
    })

    it.each([
      ['no spaces', '@scope(.a)to(.b)'],
      ['extra spaces around the keywords', '@scope   (.a)   to   (.b)']
    ])('given a scope rule with %s, when matched, then captures from and to', (_name, rule) => {
      expect(matchScope(rule)?.slice(1)).toEqual(['.a', '.b'])
    })

    it('given text without a scope rule, when matched, then returns null', () => {
      expect(matchScope('@media screen')).toBeNull()
    })
  })

  describe('animationNameValueRegex', () => {
    it('given a declaration block, when matched, then captures the animation name only', () => {
      const match = animationNameValueRegex.exec('color: red; animation-name: spin; top: 0;')

      expect(match?.[1]).toBe('spin')
    })
  })

  describe('supportsConditionTextToScopeRuleText', () => {
    it('given a wrapped condition, when converted, then removes the outer braces', () => {
      expect(supportsConditionTextToScopeRuleText('(@scope (.a) to (.b))')).toBe('@scope (.a) to (.b)')
    })
  })

  describe('normalize', () => {
    it('given white space and new lines, when normalized, then removes them', () => {
      expect(normalize(' .a >\n\t.b ')).toBe('.a>.b')
    })
  })

  describe('nodeToStyleIdSelectors', () => {
    it('given a node without style id, when mapped, then returns the dynamic styles selector', () => {
      expect(nodeToStyleIdSelectors(styleNode({}))).toEqual([dynamicPortalLayoutStylesSheetId])
    })

    it('given a shell node, when mapped, then returns both shell selectors', () => {
      const selectors = nodeToStyleIdSelectors(styleNode({ 'data-style-id': 'shell-ui' }))

      expect(selectors).toEqual([shellStylesSheetId, `${shellStylesSheetId}[data-no-portal-layout-styles]`])
    })

    it('given an app node needing portal styles, when mapped, then includes the portal selector', () => {
      const selectors = nodeToStyleIdSelectors(styleNode({ 'data-style-id': 'app' }))

      expect(selectors).toEqual([
        '[data-style-id="app"]:is([data-no-portal-layout-styles], [data-mfe-element])',
        portalLayoutStylesSheetId
      ])
    })

    it('given an app node without portal styles, when mapped, then returns app selectors only', () => {
      const node = styleNode({ 'data-style-id': 'app', 'data-no-portal-layout-styles': '' })

      expect(nodeToStyleIdSelectors(node)).toEqual([
        '[data-style-id="app"]:is([data-no-portal-layout-styles], [data-mfe-element])',
        '[data-style-id="app"][data-no-portal-layout-styles]'
      ])
    })
  })

  describe('scopeFromToUniqueId', () => {
    it.each([
      ['the portal styles selector', portalLayoutStylesSheetId, 'portal-layout-styles'],
      ['the dynamic styles selector', dynamicPortalLayoutStylesSheetId, 'dynamic-portal-layout-styles'],
      ['an app selector', '[data-style-id="my product|app_1"]', 'my-product-app-1'],
      ['a selector without style id', '.a', '']
    ])('given %s, when mapped, then returns its scope id', (_name, from, expected) => {
      expect(scopeFromToUniqueId(from)).toBe(expected)
    })
  })
})
