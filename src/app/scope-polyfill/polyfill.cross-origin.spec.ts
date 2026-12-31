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

/** A style sheet that does not let its rules be read, as a browser treats one of another origin or a loading one. */
function unreadableSheet(error: Error) {
  const sheet = createSheet('')
  Object.defineProperty(sheet, 'cssRules', {
    get: () => {
      throw error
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

  it.each(['SecurityError', 'InvalidAccessError'])(
    'given a sheet whose rules fail with %s, when an element is appended, then the scoped sheet is updated',
    (errorName) => {
      const app = renderApp('')
      const scoped = createSheet(scopedCss('.a {color: red;}'))
      const unreadable = unreadableSheet(new DOMException('blocked', errorName))
      vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(unreadable, scoped))

      appendParagraph(app)

      expect(scoped.texts()).toEqual([`.a:where(${firstPath}) {color: red;}`])
    }
  )

  it('given a sheet that fails for another reason, when it is searched, then the error is raised', () => {
    const sheet = asSheet(unreadableSheet(new TypeError('broken')))

    expect(() => findSupportsRule(sheet)).toThrow('broken')
  })
})
