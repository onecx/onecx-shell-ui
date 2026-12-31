import { CssStyleSheetHandler } from 'src/scope-polyfill/css-style-sheet-updater'
import { installFakeCssRuleClasses } from './cssom.fake'
import { asSheet, createScopedSheet, firstChild, renderApp, scopedCss, updateSheet } from './scoped-sheet.fixtures'

describe('CssStyleSheetHandler original selectors', () => {
  beforeAll(() => installFakeCssRuleClasses())

  it.each([
    ['.a:where(.b)', '.a:where(.b):where(0)'],
    ['.a:where(:hover)', '.a:where(:hover):where(0)'],
    [':where(.dark) .card', ':where(.dark) .card:where(0)']
  ])('given an author :where() in %s without a match, when updated, then it is kept', (selector, expected) => {
    renderApp('<p class="a"></p>')
    const sheet = createScopedSheet(`${selector} {color: red;}`)

    updateSheet(sheet)

    expect(sheet.texts()).toEqual([`${expected} {color: red;}`])
  })

  it('given an updated sheet that gets another supports rule, when changed again, then paths do not pile up', () => {
    renderApp('<p class="a"></p>')
    const sheet = createScopedSheet('.a {color: red;}')
    updateSheet(sheet)
    sheet.insertRule(scopedCss('.z {color: red;}'), 1)

    CssStyleSheetHandler.changeToScopedSheet(asSheet(sheet))
    updateSheet(sheet)

    expect(sheet.texts()[0]).toBe(`.a:where(${firstChild}) {color: red;}`)
  })

  it('given a scope whose only root is removed, when updated, then the :scope rule matches nothing', () => {
    renderApp('')
    const sheet = createScopedSheet(':scope {color: red;}')
    updateSheet(sheet)
    document.body.innerHTML = ''

    updateSheet(sheet)

    expect(sheet.texts()).toEqual([':scope:where(0) {color: red;}'])
  })

  it('given a scope with two roots, when updated, then the :scope rule selects both', () => {
    document.body.innerHTML = '<div data-style-id="app"></div><div data-style-id="app"></div>'
    const sheet = createScopedSheet(':scope {color: red;}')

    updateSheet(sheet)

    expect(sheet.texts()).toEqual([
      `:root  > :nth-child(2)  > :nth-child(1) , :root  > :nth-child(2)  > :nth-child(2)  {color: red;}`
    ])
  })

  it('given empty selections as a browser serializes them, when updated, then they are replaced', () => {
    renderApp('<p class="a"></p>')
    const sheet = createScopedSheet('.a:where() {color: red;}')

    updateSheet(sheet)

    expect(sheet.texts()).toEqual([`.a:where(${firstChild}) {color: red;}`])
  })

  it('given a standalone empty selection as a browser serializes it, when updated, then it selects any element', () => {
    renderApp('<div class="a"><p></p></div>')
    const sheet = createScopedSheet('.a :where() {color: red;}')

    updateSheet(sheet)

    expect(sheet.texts()).toEqual([`.a *:where(${firstChild} > :nth-child(1) ) {color: red;}`])
  })
})
