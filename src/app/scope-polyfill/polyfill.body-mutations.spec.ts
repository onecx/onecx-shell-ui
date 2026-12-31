import { updateStyleSheets } from 'src/scope-polyfill/polyfill'
import { installFakeCssRuleClasses } from './cssom.fake'
import { recordMutations } from './mutation-records.fixtures'
import { asStyleSheetList, createSheet, trackObservers } from './polyfill.fixtures'

function appWrapper(styleId: string) {
  const wrapper = document.createElement('div')
  wrapper.dataset['styleId'] = styleId
  wrapper.dataset['mfeElement'] = ''
  wrapper.innerHTML = '<p class="a"></p>'
  return wrapper
}

function useAppSheet(styleId: string) {
  return createSheet(
    `@supports (@scope([data-style-id="${styleId}"]:is([data-no-portal-layout-styles], [data-mfe-element])) to ([data-style-isolation])) {.a {color: red;}}`
  )
}

function selected(sheet: ReturnType<typeof useAppSheet>) {
  return document.querySelector(sheet.texts()[0].split(' {')[0])
}

describe('scope polyfill updates for wrappers in the body', () => {
  let disconnectObservers: () => void

  beforeAll(() => installFakeCssRuleClasses())
  beforeEach(() => {
    document.body.innerHTML = ''
    disconnectObservers = trackObservers()
  })
  afterEach(() => {
    disconnectObservers()
    vi.restoreAllMocks()
  })

  it('given a text before a wrapper in one record, when updated, then the sheet of the wrapper is updated', () => {
    const sheet = useAppSheet('app')
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))
    const wrapper = appWrapper('app')

    updateStyleSheets(recordMutations(document.body, () => document.body.append('text', wrapper)))

    expect(selected(sheet)).toBe(wrapper.firstElementChild)
  })

  it('given two wrappers in one record, when updated, then the sheets of both are updated', () => {
    const first = useAppSheet('first')
    const second = useAppSheet('second')
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(first, second))
    const wrappers = [appWrapper('first'), appWrapper('second')]

    updateStyleSheets(recordMutations(document.body, () => document.body.append(...wrappers)))

    expect([selected(first), selected(second)]).toEqual(wrappers.map((wrapper) => wrapper.firstElementChild))
  })

  it('given a comment record before a wrapper record, when updated, then the sheet of the wrapper is updated', () => {
    const sheet = useAppSheet('app')
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))
    const wrapper = appWrapper('app')
    const records = recordMutations(document.body, () => {
      document.body.append(document.createComment('note'))
      document.body.append(wrapper)
    })

    updateStyleSheets(records)

    expect(selected(sheet)).toBe(wrapper.firstElementChild)
  })
})
