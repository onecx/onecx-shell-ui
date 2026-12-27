import { applyPerformancePolyfill } from 'src/scope-polyfill/polyfill'
import { installFakeCssRuleClasses } from './cssom.fake'
import { createSheet, flushObservers, scopeFrom, scopedCss, trackObservers } from './polyfill.fixtures'

/** The scope root as it is written into rewritten rules: without any white space. */
const wrapper = scopeFrom.replace(' ', '')
const rules = '.a {color: red;} @font-face {font-family: x;}'

function createStyle(css: string) {
  const style = document.createElement('style')
  const sheet = createSheet(css)
  Object.defineProperty(style, 'sheet', { get: () => sheet })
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

  it('given the original css is known, when applied, then the style is replaced at the end of the head', () => {
    const { style } = addStyle(scopedCss(rules))
    style.setAttribute('data-x', '1')
    Object.assign(style, { onecxOriginalCss: ':root {color: red;} html .a {color: blue;}' })
    document.head.appendChild(document.createElement('meta'))

    applyPerformancePolyfill()

    expect(document.head.innerHTML).toBe(
      `<meta><style data-x="1">@font-face {font-family: x;} :where(${scopeFrom}) {& {color: red;} & .a {color: blue;}}</style>`
    )
  })

  it('given a supports rule without a scope, when applied, then a warning is logged and it is kept', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { sheet } = addStyle('@supports (display: grid) {.a {color: red;}}')

    applyPerformancePolyfill()

    expect([warn.mock.calls[0], sheet.texts().length]).toEqual([['Expected to have a scoped sheet for:', sheet], 1])
  })

  it('given a style without a supports rule, when applied, then it is kept', () => {
    const { sheet } = addStyle('.a {color: red;}')

    applyPerformancePolyfill()

    expect(sheet.texts()).toEqual(['.a {color: red;}'])
  })

  it('given performance mode, when a scoped style is added to the head, then it is rewritten', async () => {
    applyPerformancePolyfill()

    const { sheet } = addStyle(scopedCss('.a {color: red;}'))
    await flushObservers()

    expect(sheet.texts()).toEqual([`${wrapper} { .a {color: red;}}`])
  })
})
