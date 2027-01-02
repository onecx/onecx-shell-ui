import { CssStyleSheetHandler } from 'src/scope-polyfill/css-style-sheet-updater'
import { FakeStyleSheet, installFakeCssRuleClasses } from './cssom.fake'
import { asSheet, createScopedSheet } from './scoped-sheet.fixtures'

describe('CssStyleSheetHandler.changeToScopedSheet', () => {
  beforeAll(() => installFakeCssRuleClasses())

  afterEach(() => vi.restoreAllMocks())

  it('given a sheet without a supports rule, when changed, then it warns and leaves the rules', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const sheet = new FakeStyleSheet('.a {color: red;}')

    CssStyleSheetHandler.changeToScopedSheet(asSheet(sheet))

    expect(sheet.texts()).toEqual(['.a {color: red;}'])
    expect(warn).toHaveBeenCalledWith('Expected style sheet with supports rule, but received one without any.')
  })

  it('given a supports rule without a scope, when changed, then it is left as it is', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const sheet = new FakeStyleSheet('@supports (display: grid) {.a {color: red;}}')

    CssStyleSheetHandler.changeToScopedSheet(asSheet(sheet))

    expect(sheet.texts()).toEqual(['@supports (display: grid) {.a {color: red;}}'])
  })

  it('given an unscoped supports rule before a scoped one, when changed, then the scoped rules are applied', () => {
    const sheet = new FakeStyleSheet(
      '@supports (display: grid) {.z {color: red;}} @supports (@scope([data-style-id="app"]) to ([data-style-isolation])) {.a {color: red;}}'
    )

    CssStyleSheetHandler.changeToScopedSheet(asSheet(sheet))

    expect(sheet.texts()).toEqual(['@supports (display: grid) {.z {color: red;}}', '.a:where(0) {color: red;}'])
  })

  it('given a scoped sheet, when changed, then the scope is recorded on the owner node', () => {
    const sheet = createScopedSheet('@keyframes fade {from {color: red;}}')

    expect(sheet.ownerNode).toMatchObject({
      ocxMatch: '@scope([data-style-id="app"])to([data-style-isolation])',
      ocxFrom: '[data-style-id="app"]',
      ocxTo: '[data-style-isolation]',
      ocxScopeUniqueId: 'app',
      ocxKeyFrames: ['fade']
    })
  })

  it('given scoped style rules, when changed, then they replace the supports rule with an empty selection', () => {
    const sheet = createScopedSheet('.a, .b::before {color: red;} :scope {color: blue;}')

    expect(sheet.texts()).toEqual(['.a:where(0),.b:where(0)::before {color: red;}', ':scope:where(0) {color: blue;}'])
  })

  it('given a rule after the supports rule, when changed, then only the supports rule is replaced', () => {
    const sheet = new FakeStyleSheet(
      '@supports (@scope([data-style-id="app"]) to ([data-style-isolation])) {.a {color: red;}} .z {color: red;}'
    )

    CssStyleSheetHandler.changeToScopedSheet(asSheet(sheet))

    expect(sheet.texts()).toEqual(['.z {color: red;}', '.a:where(0) {color: red;}'])
  })

  it('given a nested rule without text, when changed, then it is left out of its parent', () => {
    const sheet = new FakeStyleSheet(
      '@supports (@scope([data-style-id="app"]) to ([data-style-isolation])) {.a {color: red; @media (min-width: 1px) {.b {color: blue;}}}}'
    )
    const parent = (sheet.cssRules[0] as unknown as { cssRules: { cssRules: object[] }[] }).cssRules[0]
    Object.defineProperty(parent.cssRules[0], 'cssText', { value: '' })

    CssStyleSheetHandler.changeToScopedSheet(asSheet(sheet))

    expect(sheet.texts()).toEqual(['.a:where(0) {color: red;}'])
  })

  it('given a rule outside the supports rule, when changed, then the scoped rules are appended after it', () => {
    const sheet = new FakeStyleSheet(
      '.z {color: red;} @supports (@scope([data-style-id="app"]) to ([data-style-isolation])) {.a {color: red;}}'
    )

    CssStyleSheetHandler.changeToScopedSheet(asSheet(sheet))

    expect(sheet.texts()).toEqual(['.z {color: red;}', '.a:where(0) {color: red;}'])
  })

  it('given rules in media and layer blocks, when changed, then the inner selectors are scoped', () => {
    const sheet = createScopedSheet('@media screen {.a {color: red;}} @layer base {.b {color: red;}}')

    expect(sheet.texts()).toEqual([
      '@media screen {.a:where(0) {color: red;}}',
      '@layer base {.b:where(0) {color: red;}}'
    ])
  })

  it('given nested style rules, when changed, then parent and child selectors are scoped', () => {
    const sheet = createScopedSheet('.a {color: red; & .b {color: blue;}}')

    expect(sheet.texts()).toEqual(['.a:where(0) {color: red; & .b:where(0) {color: blue;}}'])
  })

  it('given a parent rule without own declarations, when changed, then the child selector is scoped', () => {
    const sheet = createScopedSheet('.a {& .b {color: blue;}}')

    expect(sheet.texts()).toEqual(['.a:where(0) { & .b:where(0) {color: blue;}}'])
  })

  it('given a keyframes animation of the sheet, when changed, then its name and references get the scope id', () => {
    const sheet = createScopedSheet('@keyframes fade {from {color: red;}} .a {animation-name: fade;}')

    expect(sheet.texts()).toEqual([
      '@keyframes fade-app {from {color: red;}}',
      '.a:where(0) {animation-name: fade-app;}'
    ])
  })

  it('given a keyframes name that occurs in the at-keyword, when changed, then only the name gets the scope id', () => {
    const sheet = createScopedSheet('@keyframes k {from {color: red;}}')

    expect(sheet.texts()).toEqual(['@keyframes k-app {from {color: red;}}'])
  })

  it('given a parent rule with an own animation, when changed, then the reference gets the scope id', () => {
    const sheet = createScopedSheet(
      '@keyframes fade {from {color: red;}} .a {animation-name: fade; & .b {color: blue;}}'
    )

    expect(sheet.texts()[1]).toContain('.a:where(0) {animation-name: fade-app;')
  })

  it('given an animation defined elsewhere, when changed, then its name is kept', () => {
    const sheet = createScopedSheet('.a {animation-name: spin;}')

    expect(sheet.texts()).toEqual(['.a:where(0) {animation-name: spin;}'])
  })

  it('given a font face rule, when changed, then it is kept unchanged', () => {
    const sheet = createScopedSheet('@font-face {font-family: x;}')

    expect(sheet.texts()).toEqual(['@font-face {font-family: x;}'])
  })
})
