import { updateStyleSheets } from 'src/scope-polyfill/polyfill'
import { installFakeCssRuleClasses } from './cssom.fake'
import { recordMutations } from './mutation-records.fixtures'
import { asStyleSheetList, createSheet, renderApp, scopedCss, trackObservers } from './polyfill.fixtures'

function scopedSheet(rules = '.bar {color: red;}') {
  const sheet = createSheet(scopedCss(rules))
  vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))
  return sheet
}

function selected(sheet: ReturnType<typeof scopedSheet>) {
  return Array.from(document.querySelectorAll(sheet.texts()[0].split(' {')[0]))
}

describe('scope polyfill updates after a removal', () => {
  let disconnectObservers: () => void

  beforeAll(() => installFakeCssRuleClasses())
  beforeEach(() => (disconnectObservers = trackObservers()))
  afterEach(() => {
    disconnectObservers()
    vi.restoreAllMocks()
  })

  it('given a styled last child, when the first child is removed, then it is still selected', () => {
    const app = renderApp('<p></p><p></p><p class="bar"></p>')
    const sheet = scopedSheet()
    updateStyleSheets(recordMutations(app, () => app.setAttribute('title', 'app')))
    const bar = app.querySelector('.bar')

    updateStyleSheets(recordMutations(app, () => app.children[0].remove()))

    expect(selected(sheet)).toEqual([bar])
  })

  it('given a rule naming the container, when its first child is removed, then the child is still selected', () => {
    const app = renderApp('<div class="list"><p></p><p class="bar"></p></div>')
    const sheet = scopedSheet('.list .bar {color: red;}')
    const list = app.children[0]
    updateStyleSheets(recordMutations(app, () => app.setAttribute('title', 'app')))

    updateStyleSheets(recordMutations(list, () => list.children[0].remove()))

    expect(selected(sheet)).toEqual([app.querySelector('.bar')])
  })

  it('given a styled child, when a text before it is removed, then it is still selected', () => {
    const app = renderApp('text<p class="bar"></p>')
    const sheet = scopedSheet()
    updateStyleSheets(recordMutations(app, () => app.setAttribute('title', 'app')))

    updateStyleSheets(recordMutations(app, () => app.firstChild?.remove()))

    expect(selected(sheet)).toEqual([app.querySelector('.bar')])
  })
})
