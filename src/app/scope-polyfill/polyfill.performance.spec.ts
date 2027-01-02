import { applyPerformancePolyfill } from 'src/scope-polyfill/polyfill'
import { installFakeCssRuleClasses } from './cssom.fake'
import { createSheet, flushObservers, scopeFrom, scopedCss, trackObservers } from './polyfill.fixtures'

/** The scope root as it is written into rewritten rules: without any white space. */
const wrapper = scopeFrom.replace(' ', '')
const rules = '.a {color: red;} @font-face {font-family: x;}'

function createStyle(css: string) {
  const style = document.createElement('style')
  const sheet = createSheet(css)
  // Like a browser, a rewritten element has a new sheet, without the rule just deconstructed. Else the observer
  // would see the rewrite, find the same rule and rewrite for ever.
  const rewritten = createSheet('')
  Object.defineProperty(style, 'sheet', { get: () => (style.textContent ? rewritten : sheet) })
  return { style, sheet }
}

function addStyle(css: string) {
  const created = createStyle(css)
  document.head.appendChild(created.style)
  return created
}

describe('scope polyfill performance mode', () => {
  beforeAll(() => installFakeCssRuleClasses())
  beforeEach(() => (document.head.innerHTML = ''))
  let disconnectObservers: () => void

  beforeEach(() => (disconnectObservers = trackObservers()))
  afterEach(() => {
    disconnectObservers()
    vi.restoreAllMocks()
    Reflect.deleteProperty(globalThis, 'CSSScopeRule')
  })

  it('given native @scope, when applied, then existing scoped styles are left untouched', () => {
    Object.assign(globalThis, { CSSScopeRule: class {} })
    const { sheet } = addStyle(scopedCss(rules))

    applyPerformancePolyfill()

    expect(sheet.texts()[0]).toContain('@supports')
  })

  it('given an existing scoped style, when applied, then style rules are wrapped in the scope root', () => {
    const { sheet } = addStyle(
      scopedCss(':scope {color: red;} @font-face {font-family: x;} @keyframes spin {from {opacity: 1;}}')
    )

    applyPerformancePolyfill()

    expect(sheet.texts()).toEqual([
      `${wrapper} { & {color: red;}}`,
      '@font-face {font-family: x;}',
      '@keyframes spin {from {opacity: 1;}}'
    ])
  })

  it('given the original css is known, when applied, then the style element is rewritten in place', () => {
    const { style } = addStyle(scopedCss(rules))
    style.setAttribute('data-x', '1')
    Object.assign(style, { onecxOriginalCss: ':root {color: red;} html .a {color: blue;}' })
    document.head.appendChild(document.createElement('meta'))

    applyPerformancePolyfill()

    expect(document.head.innerHTML).toBe(
      `<style data-x="1">@font-face {font-family: x;} :where(${scopeFrom}) {& {color: red;} & .a {color: blue;}}</style><meta>`
    )
    expect(document.head.querySelector('style')).toBe(style)
  })

  it.each([
    ['.html-content {}', '.html-content {}'],
    ['.root, xhtml, my-root, html-x, .a\\:root {}', '.root, xhtml, my-root, html-x, .a\\:root {}'],
    ['#html, a.html, [data-html] {}', '#html, a.html, [data-html] {}'],
    ['html:root, html.dark, :root:hover {}', '&&, &.dark, &:hover {}']
  ])('given the original css %s, when applied, then only :root and html are replaced', (original, expected) => {
    const { style } = addStyle(scopedCss(rules))
    Object.assign(style, { onecxOriginalCss: original })

    applyPerformancePolyfill()

    expect(document.head.querySelector('style')?.textContent).toContain(`{${expected}}`)
  })

  it('given a supports rule without a scope, when applied, then it is kept without a warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { sheet } = addStyle('@supports (display: grid) {.a {color: red;}}')

    applyPerformancePolyfill()

    expect([warn.mock.calls.length, sheet.texts().length]).toEqual([0, 1])
  })

  it('given a style without a supports rule, when applied, then it is kept', () => {
    const { sheet } = addStyle('.a {color: red;}')

    applyPerformancePolyfill()

    expect(sheet.texts()).toEqual(['.a {color: red;}'])
  })

  it('given a style that left the document before it is processed, when observed, then it is left alone', async () => {
    applyPerformancePolyfill()
    const style = document.createElement('style')
    style.textContent = scopedCss('.a {color: red;}')

    document.head.appendChild(style)
    style.remove()
    await flushObservers()

    expect(style.textContent).toBe(scopedCss('.a {color: red;}'))
  })

  it('given performance mode, when a link with a scoped sheet is added to the head, then its sheet is left untouched', async () => {
    applyPerformancePolyfill()
    const sheet = createSheet(scopedCss(rules))
    const link = document.createElement('link')
    Object.defineProperty(link, 'sheet', { get: () => sheet })

    document.head.appendChild(link)
    await flushObservers()

    expect(sheet.texts()).toEqual([scopedCss(rules)])
  })

  it('given performance mode, when a scoped style is added below an element of the head, then it is rewritten', async () => {
    applyPerformancePolyfill()
    const container = document.createElement('div')
    document.head.appendChild(container)
    await flushObservers()
    const { style, sheet } = createStyle(scopedCss('.a {color: red;}'))

    container.appendChild(style)
    await flushObservers()

    expect(sheet.texts()).toEqual([`${wrapper} { .a {color: red;}}`])
  })

  it('given performance mode, when an attribute of a style in the head changes, then its scoped rules are rewritten', async () => {
    const plain = createSheet('.a {color: red;}')
    const scoped = createSheet(scopedCss('.a {color: red;}'))
    let current = plain
    const style = document.createElement('style')
    Object.defineProperty(style, 'sheet', { get: () => current })
    document.head.appendChild(style)
    applyPerformancePolyfill()
    current = scoped

    style.setAttribute('data-changed', '')
    await flushObservers()

    expect(scoped.texts()).toEqual([`${wrapper} { .a {color: red;}}`])
  })

  it('given performance mode, when a scoped style is added to the head, then it is rewritten', async () => {
    applyPerformancePolyfill()

    const { sheet } = addStyle(scopedCss('.a {color: red;}'))
    await flushObservers()

    expect(sheet.texts()).toEqual([`${wrapper} { .a {color: red;}}`])
  })
})
