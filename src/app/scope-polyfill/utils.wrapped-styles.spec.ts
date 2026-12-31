import { updateStyleSheets } from 'src/scope-polyfill/polyfill'
import { installFakeCssRuleClasses } from './cssom.fake'
import { recordMutations } from './mutation-records.fixtures'
import { asStyleSheetList, createSheet, firstPath, renderApp, scopedCss, trackObservers } from './polyfill.fixtures'

const unselected = '.a:where(0) {color: red;}'
const styled = `.a:where(${firstPath}) {color: red;}`

function wrappedSheet(styleId: string) {
  return createSheet(`@supports (@scope([data-style-id="${styleId}"]) to ([data-style-isolation])) {.a {color: red;}}`)
}

function addParagraph(parent: HTMLElement) {
  const paragraph = document.createElement('p')
  paragraph.className = 'a'
  return recordMutations(parent, () => parent.append(paragraph))
}

describe('scope polyfill updates of wrapped application styles', () => {
  let disconnectObservers: () => void

  beforeAll(() => installFakeCssRuleClasses())
  beforeEach(() => (disconnectObservers = trackObservers()))
  afterEach(() => {
    disconnectObservers()
    vi.restoreAllMocks()
  })

  it('given wrapped and library styles of an app, when an element is added in it, then both are updated', () => {
    const app = renderApp('')
    const wrapped = wrappedSheet('app')
    const library = createSheet(scopedCss('.a {color: red;}'))
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(wrapped, library))

    updateStyleSheets(addParagraph(app))

    expect([wrapped.texts(), library.texts()]).toEqual([[styled], [styled]])
  })

  it('given wrapped styles of another app, when an element is added in an app, then they are left', () => {
    const app = renderApp('')
    const own = wrappedSheet('app')
    const other = wrappedSheet('other')
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(own, other))

    updateStyleSheets(addParagraph(app))

    expect([own.texts(), other.texts()]).toEqual([[styled], [unselected]])
  })
})
