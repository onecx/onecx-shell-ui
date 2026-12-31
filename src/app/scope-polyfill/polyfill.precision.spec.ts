import { applyPrecisionPolyfill } from 'src/scope-polyfill/polyfill'
import { installFakeCssRuleClasses } from './cssom.fake'
import {
  asStyleSheetList,
  createSheet,
  firstPath,
  flushObservers,
  rememberDomMembers,
  renderApp,
  scopedCss,
  trackObservers
} from './polyfill.fixtures'

const styled = `.a:where(${firstPath}) {color: red;}`

async function renderParagraphWithSheet() {
  const app = renderApp('<p></p>')
  await flushObservers()
  const sheet = createSheet(scopedCss('.a {color: red;}'))
  vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))
  return { paragraph: app.children[0], sheet }
}

describe('scope polyfill precision mode without native @scope', () => {
  let disconnectObservers: () => void

  beforeAll(() => installFakeCssRuleClasses())
  beforeAll(() => rememberDomMembers())
  beforeAll(() => {
    disconnectObservers = trackObservers()
    applyPrecisionPolyfill()
  })
  afterEach(() => vi.restoreAllMocks())
  afterAll(() => disconnectObservers())

  it('given precision mode, when a class is added, then the sheet is updated at once', async () => {
    const { paragraph, sheet } = await renderParagraphWithSheet()

    paragraph.classList.add('a')

    expect(sheet.texts()).toEqual([styled])
  })

  it('given precision mode, when the class attribute is set, then the sheet is updated by observation', async () => {
    const { paragraph, sheet } = await renderParagraphWithSheet()

    paragraph.setAttribute('class', 'a')
    await flushObservers()

    expect(sheet.texts()).toEqual([styled])
  })
})
