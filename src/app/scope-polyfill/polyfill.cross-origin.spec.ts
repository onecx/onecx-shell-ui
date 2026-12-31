import { applyPrecisionPolyfill } from 'src/scope-polyfill/polyfill'
import { findSupportsRule } from 'src/scope-polyfill/utils'
import { installFakeCssRuleClasses } from './cssom.fake'
import {
  asStyleSheetList,
  createSheet,
  firstPath,
  rememberDomMembers,
  renderApp,
  scopedCss,
  trackObservers
} from './polyfill.fixtures'
import { asSheet } from './scoped-sheet.fixtures'

/** A style sheet that does not let its rules be read, as a browser treats one of another origin. */
function unreadableSheet(errorName: string) {
  const sheet = createSheet('')
  Object.defineProperty(sheet, 'cssRules', {
    get: () => {
      throw new DOMException('blocked', errorName)
    }
  })
  return sheet
}

function appendParagraph(app: HTMLElement) {
  const paragraph = document.createElement('p')
  paragraph.className = 'a'
  app.appendChild(paragraph)
}

describe('scope polyfill precision mode with unreadable style sheets', () => {
  let disconnectObservers: () => void

  beforeAll(() => installFakeCssRuleClasses())
  beforeAll(() => rememberDomMembers())
  beforeAll(() => {
    disconnectObservers = trackObservers()
    applyPrecisionPolyfill()
  })
  afterEach(() => vi.restoreAllMocks())
  afterAll(() => disconnectObservers())

  it('given a cross-origin sheet, when an element is appended, then the scoped sheet is updated', () => {
    const app = renderApp('')
    const scoped = createSheet(scopedCss('.a {color: red;}'))
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(unreadableSheet('SecurityError'), scoped))

    appendParagraph(app)

    expect(scoped.texts()).toEqual([`.a:where(${firstPath}) {color: red;}`])
  })

  it('given a sheet that fails for another reason, when it is searched, then the error is raised', () => {
    const sheet = asSheet(unreadableSheet('InvalidStateError'))

    expect(() => findSupportsRule(sheet)).toThrow('blocked')
  })
})
