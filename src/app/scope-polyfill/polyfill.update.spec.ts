import { CssStyleSheetHandler } from 'src/scope-polyfill/css-style-sheet-updater'
import { createNodeList, updateStyleSheets } from 'src/scope-polyfill/polyfill'
import { installFakeCssRuleClasses } from './cssom.fake'
import {
  createSheet,
  firstPath,
  flushObservers,
  asStyleSheetList,
  renderApp,
  scopedCss,
  trackObservers
} from './polyfill.fixtures'

function childListMutation(target: Node, added: Node[], removed: Node[] = []) {
  return {
    type: 'childList',
    target,
    addedNodes: createNodeList(added),
    removedNodes: createNodeList(removed)
  } as MutationRecord
}

function classMutation(target: Node) {
  return {
    type: 'attributes',
    target,
    addedNodes: createNodeList([]),
    removedNodes: createNodeList([])
  } as unknown as MutationRecord
}

describe('scope polyfill updateStyleSheets', () => {
  let disconnectObservers: () => void

  beforeAll(() => installFakeCssRuleClasses())
  beforeEach(() => (disconnectObservers = trackObservers()))
  afterEach(() => {
    disconnectObservers()
    vi.restoreAllMocks()
  })

  it('given an attribute selector with a dot, when its link is added, then the rule points to it', () => {
    const app = renderApp('<a href="file.pdf"></a>')
    const sheet = createSheet(scopedCss('a[href$=".pdf"] {color: red;}'))
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))

    updateStyleSheets([childListMutation(app, Array.from(app.children))])

    expect(sheet.texts()).toEqual([`a[href$=".pdf"]:where(${firstPath}) {color: red;}`])
  })

  it('given no changed elements, when updated, then scoped css is left untouched', () => {
    const sheet = createSheet(scopedCss('.a {color: red;}'))
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))

    updateStyleSheets([])

    expect(sheet.texts()[0]).toContain('@supports')
  })

  it('given a change inside the scope, when updated, then the rule points to the matching element', () => {
    const app = renderApp('<p class="a"></p>')
    const sheet = createSheet(scopedCss('.a {color: red;}'))
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))

    updateStyleSheets([classMutation(app.children[0])])

    expect(sheet.texts()).toEqual([`.a:where(${firstPath}) {color: red;}`])
  })

  it('given a change in another scope, when updated, then the rule selects nothing', () => {
    document.body.innerHTML =
      '<div data-style-id="app" data-mfe-element><p class="a"></p></div><div data-style-id="other"><p></p></div>'
    const sheet = createSheet(scopedCss('.a {color: red;}'))
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))

    updateStyleSheets([classMutation(document.body.children[1].children[0])])

    expect(sheet.texts()).toEqual(['.a:where(0) {color: red;}'])
  })

  it('given a change in a part of the scope without matches, when updated, then the rule is not touched', () => {
    const app = renderApp('<p class="a"></p><div><span></span></div>')
    const sheet = createSheet(scopedCss('.a {color: red;}'))
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))

    updateStyleSheets([classMutation(app.children[1].children[0])])

    expect(sheet.texts()).toEqual(['.a:where(0) {color: red;}'])
  })

  it('given a wrapper added to the body, when updated, then the rule of its scope is applied', () => {
    const app = renderApp('<p class="a"></p>')
    const sheet = createSheet(scopedCss('.a {color: red;}'))
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))

    updateStyleSheets([childListMutation(document.body, [app])])

    expect(sheet.texts()).toEqual([`.a:where(${firstPath}) {color: red;}`])
  })

  it('given a change on the root element outside any scope, when updated, then the rule selects nothing', () => {
    renderApp('<p class="a"></p>')
    const sheet = createSheet(scopedCss('.a {color: red;}'))
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))

    updateStyleSheets([classMutation(document.documentElement)])

    expect(sheet.texts()).toEqual(['.a:where(0) {color: red;}'])
  })

  it('given a transformed sheet, when its style node changes, then all its rules are updated', async () => {
    const sheet = createSheet(scopedCss('.a {color: red;}'))
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))
    updateStyleSheets([classMutation(renderApp(''))])
    renderApp('<p class="a"></p>')

    sheet.ownerNode.append('changed')
    await flushObservers()

    expect(sheet.texts()).toEqual([`.a:where(${firstPath}) {color: red;}`])
  })

  it('given new scoped css in a transformed sheet, when its style node changes, then it is transformed', async () => {
    const sheet = createSheet(scopedCss('.a {color: red;}'))
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))
    updateStyleSheets([classMutation(renderApp(''))])
    sheet.insertRule(scopedCss('.b {color: blue;}'), 0)
    renderApp('<p class="b"></p>')

    sheet.ownerNode.append('changed')
    await flushObservers()

    expect(sheet.texts()).toContain(`.b:where(${firstPath}) {color: blue;}`)
  })

  it('given a supports rule without a scope, when updated, then nothing is logged', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const sheet = createSheet('@supports (display: grid) {.a {color: red;}}')
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))

    updateStyleSheets([classMutation(renderApp(''))])

    expect(warn).not.toHaveBeenCalled()
  })

  it('given a sheet transformed twice, when its style node changes, then it is updated once', async () => {
    const sheet = createSheet(scopedCss('.a {color: red;}'))
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))
    updateStyleSheets([classMutation(renderApp(''))])
    sheet.insertRule(scopedCss('.b {color: blue;}'), 0)
    updateStyleSheets([classMutation(renderApp(''))])
    const update = vi.spyOn(CssStyleSheetHandler, 'updateScopedSheet')

    sheet.ownerNode.append('changed')
    await flushObservers()

    expect(update).toHaveBeenCalledTimes(1)
  })
})

describe('scope polyfill createNodeList', () => {
  const nodes = [document.createElement('a'), document.createElement('b')]

  it('given nodes, when read by index, then length and items match', () => {
    const list = createNodeList(nodes)

    expect([list.length, list.item(0), list.item(1)]).toEqual([2, nodes[0], nodes[1]])
  })

  it('given nodes, when iterated, then they are visited in order', () => {
    expect(Array.from(createNodeList(nodes))).toEqual(nodes)
  })

  it('given nodes, when forEach is used, then each node is passed', () => {
    const visit = vi.fn()

    createNodeList(nodes).forEach(visit)

    expect(visit.mock.calls.map(([node]) => node)).toEqual(nodes)
  })
})
