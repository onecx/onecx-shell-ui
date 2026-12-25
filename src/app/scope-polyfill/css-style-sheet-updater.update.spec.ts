import { installFakeCssRuleClasses } from './cssom.fake'
import { createScopedSheet, updateSheet } from './scoped-sheet.fixtures'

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
    renderApp('<p></p>')
    const sheet = createScopedSheet('.x ::marker {color: red;}')

    updateSheet(sheet)

    expect(sheet.texts()).toEqual(['.x *:where(0)::marker {color: red;}'])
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

  it('given a mutation that does not contain the selector, when updated, then the rule is left as it is', () => {
    const app = renderApp('<p class="a"></p><section></section>')
    const sheet = createScopedSheet('.a {color: red;}')

    updateSheet(sheet, [app.querySelector('section') as Element])

    expect(sheet.texts()).toEqual(['.a:where(0) {color: red;}'])
  })

  it('given a mutation that contains every part of the selector, when updated, then the rule is updated', () => {
    renderApp('<p class="a"></p>')
    const sheet = createScopedSheet('.a {color: red;}')
    const cache = new Map<string, boolean>()

    updateSheet(sheet, [document.body], cache)

    expect(sheet.texts()).toEqual([`.a:where(${firstChild}) {color: red;}`])
    expect(cache.get('.a')).toBe(true)
  })

  it('given a cached absent selector, when updated, then the rule is left as it is', () => {
    renderApp('<p class="a"></p>')
    const sheet = createScopedSheet('.a {color: red;}')

    updateSheet(sheet, [document.body], new Map([['.a', false]]))

    expect(sheet.texts()).toEqual(['.a:where(0) {color: red;}'])
  })

  it('given a scoped sheet, when updated, then its owner node is marked as adapted', () => {
    renderApp('')
    const sheet = createScopedSheet('.a {color: red;}')

    updateSheet(sheet)

    expect(sheet.ownerNode.dataset['adaptedByPolyfillInMemory']).toBe('')
  })
})
