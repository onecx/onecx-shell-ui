import { applyPrecisionPolyfill, applyScopePolyfill } from 'src/scope-polyfill/polyfill'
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

describe('scope polyfill modes', () => {
  beforeAll(() => installFakeCssRuleClasses())
  let disconnectObservers: () => void

  beforeEach(() => (disconnectObservers = trackObservers()))
  afterEach(() => {
    disconnectObservers()
    jest.restoreAllMocks()
    Reflect.deleteProperty(globalThis, 'CSSScopeRule')
  })

  it('given native @scope, when precision mode is applied, then DOM methods are not replaced', () => {
    Object.assign(globalThis, { CSSScopeRule: class {} })
    const append = HTMLElement.prototype.appendChild
    const add = DOMTokenList.prototype.add

    applyPrecisionPolyfill()

    expect([HTMLElement.prototype.appendChild, DOMTokenList.prototype.add]).toEqual([append, add])
  })

  it('given native @scope, when the body changes, then scoped css is left untouched', async () => {
    Object.assign(globalThis, { CSSScopeRule: class {} })
    const sheet = createSheet(scopedCss('.a {color: red;}'))
    jest.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))
    applyScopePolyfill()

    renderApp('<p class="a"></p>')
    await flushObservers()

    expect(sheet.texts()[0]).toContain('@supports')
  })

  it('given no native @scope, when the body changes, then scoped css is updated', async () => {
    const sheet = createSheet(scopedCss('.a {color: red;}'))
    jest.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))
    applyScopePolyfill()

    renderApp('<p class="a"></p>')
    await flushObservers()

    expect(sheet.texts()).toEqual([`.a:where(${firstPath}) {color: red;}`])
  })
})
