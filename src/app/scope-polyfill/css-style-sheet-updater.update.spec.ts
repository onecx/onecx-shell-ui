import { CssStyleSheetHandler } from 'src/scope-polyfill/css-style-sheet-updater'
import { installFakeCssRuleClasses } from './cssom.fake'
import {
  asSheet,
  checkedMutation,
  createScopedSheet,
  scopedCss,
  uncheckedMutation,
  updateSheet
} from './scoped-sheet.fixtures'

const firstChild = ':root  > :nth-child(2)  > :nth-child(1)  > :nth-child(1) '

function renderApp(content: string) {
  document.body.innerHTML = `<div data-style-id="app">${content}</div>`
  return document.body.firstElementChild as Element
}

describe('CssStyleSheetHandler.updateScopedSheet', () => {
  beforeAll(() => installFakeCssRuleClasses())

  it('given a matching element in scope, when updated, then the selector points to it', () => {
    renderApp('<p class="a"></p>')
    const sheet = createScopedSheet('.a::before {color: red;}')

    updateSheet(sheet)

    expect(sheet.texts()).toEqual([`.a:where(${firstChild})::before {color: red;}`])
  })

  it('given an already updated sheet, when the element is gone and it is updated, then nothing is selected', () => {
    renderApp('<p class="a"></p>')
    const sheet = createScopedSheet('.x > .a, .a {color: red;}')
    updateSheet(sheet)
    renderApp('')

    updateSheet(sheet)

    expect(sheet.texts()).toEqual(['.x > .a:where(0),.a:where(0) {color: red;}'])
  })

  it('given a bare pseudo element selector, when updated, then it applies to every element in scope', () => {
    renderApp('<p></p><p></p>')
    const sheet = createScopedSheet('::marker {color: red;}')
    const secondChild = ':root  > :nth-child(2)  > :nth-child(1)  > :nth-child(2) '

    updateSheet(sheet)

    expect(sheet.texts()).toEqual([`*:where(${firstChild}, ${secondChild})::marker {color: red;}`])
  })

  it('given an element behind the scope limit, when updated, then it is not selected', () => {
    renderApp('<div data-style-isolation><p class="a"></p></div>')
    const sheet = createScopedSheet('.a {color: red;}')

    updateSheet(sheet)

    expect(sheet.texts()).toEqual(['.a:where(0) {color: red;}'])
  })

  it('given a scope rule with a nested rule, when updated, then root and nested selectors are updated', () => {
    renderApp('<p class="a"></p>')
    const sheet = createScopedSheet(':scope {color: red; .a {color: blue;}}')

    updateSheet(sheet)

    expect(sheet.texts()).toEqual([
      `:root  > :nth-child(2)  > :nth-child(1)  {color: red; .a:where(${firstChild}) {color: blue;}}`
    ])
  })

  it('given a matching rule with a nested rule, when updated, then the nested selector is updated too', () => {
    renderApp('<div class="a"><p class="b"></p></div>')
    const sheet = createScopedSheet('.a {color: red; .b {color: blue;}}')

    updateSheet(sheet)

    expect(sheet.texts()).toEqual([
      `.a:where(${firstChild}) {color: red; .b:where(${firstChild} > :nth-child(1) ) {color: blue;}}`
    ])
  })

  it('given rules in media and layer blocks, when updated, then the inner selectors are updated', () => {
    renderApp('<p class="a"></p>')
    const sheet = createScopedSheet('@media screen {.a {color: red;}} @layer base {.a {color: red;}}')

    updateSheet(sheet)

    expect(sheet.texts()).toEqual([
      `@media screen {.a:where(${firstChild}) {color: red;}}`,
      `@layer base {.a:where(${firstChild}) {color: red;}}`
    ])
  })

  it('given a font face rule, when updated, then it is left as it is', () => {
    renderApp('<p class="a"></p>')
    const sheet = createScopedSheet('@font-face {font-family: x;} .a {color: red;}')

    updateSheet(sheet)

    expect(sheet.texts()).toEqual(['@font-face {font-family: x;}', `.a:where(${firstChild}) {color: red;}`])
  })

  it('given a rule added after the sheet was scoped, when updated, then it is left as it is', () => {
    renderApp('<p class="a"></p>')
    const sheet = createScopedSheet('.a {color: red;}')
    sheet.insertRule('.a {color: blue;}', 1)

    updateSheet(sheet)

    expect(sheet.texts()).toEqual([`.a:where(${firstChild}) {color: red;}`, '.a {color: blue;}'])
  })

  it('given a mutation that does not contain the selector, when updated, then the rule is left as it is', () => {
    const app = renderApp('<p class="a"></p><section></section>')
    const sheet = createScopedSheet('.a {color: red;}')

    updateSheet(sheet, checkedMutation(app.querySelector('section') as Element))

    expect(sheet.texts()).toEqual(['.a:where(0) {color: red;}'])
  })

  it('given a mutation that contains every part of the selector, when updated, then the rule is updated', () => {
    renderApp('<p class="a"></p>')
    const sheet = createScopedSheet('.a {color: red;}')
    const cache = new Map<string, boolean>()

    updateSheet(sheet, checkedMutation(document.body), cache)

    expect(sheet.texts()).toEqual([`.a:where(${firstChild}) {color: red;}`])
    expect(cache.get('.a')).toBe(true)
  })

  it('given a mutation with only the ancestor of a descendant selector, when updated, then the rule is left', () => {
    const app = renderApp('<div class="x"><p class="a"></p></div><section><div class="x"></div></section>')
    const sheet = createScopedSheet('.x .a {color: red;}')

    updateSheet(sheet, checkedMutation(app.querySelector('section') as Element))

    expect(sheet.texts()).toEqual(['.x .a:where(0) {color: red;}'])
  })

  it('given a mutation that contains only the second selector of a list, when updated, then it is updated', () => {
    renderApp('<p class="a"></p>')
    const sheet = createScopedSheet('.b, .a {color: red;}')

    updateSheet(sheet, checkedMutation(document.body))

    expect(sheet.texts()).toEqual([`.b:where(${firstChild}),.a:where(${firstChild}) {color: red;}`])
  })

  it('given no mutated elements and an enabled mutation check, when updated, then the rule is updated', () => {
    renderApp('<p class="a"></p>')
    const sheet = createScopedSheet('.a {color: red;}')

    updateSheet(sheet, checkedMutation())

    expect(sheet.texts()).toEqual([`.a:where(${firstChild}) {color: red;}`])
  })

  it('given a skipped mutation check, when the mutation lacks the selector, then the rule is still updated', () => {
    const app = renderApp('<p class="a"></p><section></section>')
    const sheet = createScopedSheet('.a {color: red;}')

    updateSheet(sheet, uncheckedMutation(app.querySelector('section') as Element))

    expect(sheet.texts()).toEqual([`.a:where(${firstChild}) {color: red;}`])
  })

  it('given a cached absent selector, when updated, then the rule is left as it is', () => {
    renderApp('<p class="a"></p>')
    const sheet = createScopedSheet('.a {color: red;}')

    updateSheet(sheet, checkedMutation(document.body), new Map([['.a', false]]))

    expect(sheet.texts()).toEqual(['.a:where(0) {color: red;}'])
  })

  it('given a scoped sheet, when updated, then its owner node is marked as adapted', () => {
    renderApp('')
    const sheet = createScopedSheet('.a {color: red;}')

    updateSheet(sheet)

    expect(sheet.ownerNode.dataset['adaptedByPolyfillInMemory']).toBe('')
  })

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
