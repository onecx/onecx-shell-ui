import { createNodeList, updateStyleSheets } from 'src/scope-polyfill/polyfill'
import { FakeStyleSheet, installFakeCssRuleClasses } from './cssom.fake'
import {
  asStyleSheetList,
  createSheet,
  firstPath,
  flushObservers,
  renderApp,
  scopedCss,
  trackObservers
} from './polyfill.fixtures'

const unselected = '.a:where(0) {color: red;}'
const styled = `.a:where(${firstPath}) {color: red;}`

function mutation(type: MutationRecordType, target: Node, removed: Node[] = []) {
  return {
    type,
    target,
    addedNodes: createNodeList([]),
    removedNodes: createNodeList(removed)
  } as unknown as MutationRecord
}

function useSheets(...sheets: FakeStyleSheet[]) {
  vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(...sheets))
}

async function changeStyleNode(sheet: FakeStyleSheet) {
  sheet.ownerNode.append('changed')
  await flushObservers()
}

describe('scope polyfill updateStyleSheets with several kinds of sheets', () => {
  let disconnectObservers: () => void

  beforeAll(() => installFakeCssRuleClasses())
  beforeEach(() => (disconnectObservers = trackObservers()))
  afterEach(() => {
    disconnectObservers()
    vi.restoreAllMocks()
  })

  it('given an ordinary sheet before a scoped one, when updated, then only the scoped one is changed', () => {
    const app = renderApp('<p class="a"></p>')
    const ordinary = createSheet('.a {color: red;}')
    const scoped = createSheet(scopedCss('.a {color: red;}'))
    useSheets(ordinary, scoped)

    updateStyleSheets([mutation('attributes', app.children[0])])

    expect([ordinary.texts(), scoped.texts()]).toEqual([['.a {color: red;}'], [styled]])
  })

  it('given two sheets of the same scope, when updated, then both point to their elements', () => {
    const app = renderApp('<p class="a b"></p>')
    const first = createSheet(scopedCss('.a {color: red;}'))
    const second = createSheet(scopedCss('.a {color: red;} .b {color: blue;}'))
    useSheets(first, second)

    updateStyleSheets([mutation('attributes', app.children[0])])

    expect([first.texts(), second.texts()]).toEqual([[styled], [styled, `.b:where(${firstPath}) {color: blue;}`]])
  })

  it('given a wrapper removed from the body, when updated, then its rules select nothing', () => {
    const app = renderApp('<p class="a"></p>')
    const sheet = createSheet(scopedCss('.a {color: red;}'))
    useSheets(sheet)
    updateStyleSheets([mutation('attributes', app.children[0])])
    app.remove()

    updateStyleSheets([mutation('childList', document.body, [app])])

    expect(sheet.texts()).toEqual([unselected])
  })

  it('given an updated sheet, when an attribute of the body changes, then its rules keep their elements', () => {
    const app = renderApp('<p class="a"></p>')
    const sheet = createSheet(scopedCss('.a {color: red;}'))
    useSheets(sheet)
    updateStyleSheets([mutation('attributes', app.children[0])])

    updateStyleSheets([mutation('attributes', document.body)])

    expect(sheet.texts()).toEqual([styled])
  })

  it('given a style node that lost its sheet, when it changes, then no error is raised', async () => {
    const sheet = new FakeStyleSheet(scopedCss('.a {color: red;}'))
    useSheets(sheet)
    updateStyleSheets([mutation('attributes', renderApp(''))])
    const onError = vi.fn((event: Event) => event.preventDefault())
    window.addEventListener('error', onError)

    await changeStyleNode(sheet)
    window.removeEventListener('error', onError)

    expect(onError).not.toHaveBeenCalled()
  })

  it('given a supports rule without a scope, when its style node changes, then it is left as it is', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const css = '@supports (display: grid) {.a {color: red;}}'
    const sheet = createSheet(css)
    useSheets(sheet)
    updateStyleSheets([mutation('attributes', renderApp('<p class="a"></p>'))])

    await changeStyleNode(sheet)

    expect(sheet.texts()).toEqual([css])
  })
})
