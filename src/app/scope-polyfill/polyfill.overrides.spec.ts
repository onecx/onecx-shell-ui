import { overrideHtmlElementAppendAndClassChanges } from 'src/scope-polyfill/polyfill'
import { FakeStyleSheet, installFakeCssRuleClasses } from './cssom.fake'
import {
  createSheet,
  firstPath,
  asStyleSheetList,
  rememberDomMembers,
  renderApp,
  scopedCss,
  secondPath
} from './polyfill.fixtures'

const firstOnly = `.a:where(${firstPath}) {color: red;}`
const secondOnly = `.a:where(${secondPath}) {color: red;}`
const both = `.a:where(${firstPath}, ${secondPath}) {color: red;}`

describe('scope polyfill DOM overrides', () => {
  let sheet: FakeStyleSheet

  function renderParagraphs(content: string) {
    return Array.from(renderApp(content).children) as HTMLElement[]
  }

  beforeAll(() => installFakeCssRuleClasses())
  beforeAll(() => rememberDomMembers())
  beforeAll(() => overrideHtmlElementAppendAndClassChanges())

  beforeEach(() => {
    sheet = createSheet(scopedCss('.a {color: red;}'))
    vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(sheet))
  })

  afterEach(() => vi.restoreAllMocks())

  it('given an element, when a child is appended, then it is returned and styled at once', () => {
    const app = renderApp('')
    const child = document.createElement('p')
    child.setAttribute('class', 'a')

    const result = app.appendChild(child)

    expect([result, sheet.texts()[0]]).toEqual([child, firstOnly])
  })

  it('given an element, when className is set, then it gets the class and is styled at once', () => {
    const [p] = renderParagraphs('<p></p>')

    p.className = 'a'

    expect([p.getAttribute('class'), sheet.texts()[0]]).toEqual(['a', firstOnly])
  })

  it('given an element with a class, when className is read, then it is returned', () => {
    const [p] = renderParagraphs('<p class="a"></p>')

    expect(p.className).toBe('a')
  })

  it('given an element, when a class is added, then it is styled at once', () => {
    const [p] = renderParagraphs('<p></p>')

    p.classList.add('a', 'z')

    expect([p.getAttribute('class'), sheet.texts()[0]]).toEqual(['a z', firstOnly])
  })

  it('given two styled elements, when a class is removed, then only the other stays styled', () => {
    const [p] = renderParagraphs('<p class="a"></p><p class="a"></p>')

    p.classList.remove('a')

    expect(sheet.texts()).toEqual([secondOnly])
  })

  it('given an element, when a class is replaced, then true is returned and it is styled', () => {
    const [p] = renderParagraphs('<p class="z"></p>')

    const result = p.classList.replace('z', 'a')

    expect([result, sheet.texts()[0]]).toEqual([true, firstOnly])
  })

  it('given an element, when a class is toggled on, then true is returned and it is styled', () => {
    const [, p] = renderParagraphs('<p class="a"></p><p></p>')

    const result = p.classList.toggle('a')

    expect([result, sheet.texts()[0]]).toEqual([true, both])
  })

  it('given an element with the class, when it is force toggled on, then true is returned and it stays styled', () => {
    const [p] = renderParagraphs('<p class="a"></p>')

    const result = p.classList.toggle('a', true)

    expect([result, sheet.texts()[0]]).toEqual([true, firstOnly])
  })

  it('given a token list without an element, when changed, then no sheet is updated', () => {
    renderApp('<p class="a"></p>')
    const holder = document.createElement('a')

    holder.relList.add('a')

    expect(sheet.texts()[0]).toContain('@supports')
  })

  it('given installed overrides, when they are installed again, then className still works', () => {
    overrideHtmlElementAppendAndClassChanges()
    const [p] = renderParagraphs('<p></p>')

    p.className = 'a'

    expect([p.className, sheet.texts()[0]]).toEqual(['a', firstOnly])
  })
})
