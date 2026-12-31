import { installFakeCssRuleClasses } from './cssom.fake'
import { createScopedSheet } from './scoped-sheet.fixtures'

const spin = '@keyframes spin {from {color: red;}}'
const renamedSpin = '@keyframes spin-app {from {color: red;}}'

function referencesAfterConversion(declarations: string) {
  return createScopedSheet(`.x {${declarations}} ${spin}`).texts()[0]
}

describe('CssStyleSheetHandler keyframes names', () => {
  beforeAll(() => installFakeCssRuleClasses())

  it('given keyframes and style rules, when converted, then only the keyframes names are recorded', () => {
    const sheet = createScopedSheet(`.x {animation: spin 1s;} ${spin}`)

    expect(sheet.ownerNode).toMatchObject({ ocxKeyFrames: ['spin'] })
  })

  it('given a nested rule below an animation, when converted, then the reference is renamed', () => {
    const sheet = createScopedSheet(`.x {animation: spin 1s; & .y {color: blue;}} ${spin}`)

    expect(sheet.texts()[0]).toBe('.x:where(0) {animation: spin-app 1s; & .y:where(0) {color: blue;}}')
  })

  it('given a declaration without a space, when converted, then the reference is renamed', () => {
    expect(referencesAfterConversion('animation:spin 1s;')).toBe('.x:where(0) {animation:spin-app 1s;}')
  })

  it('given a shorthand before the keyframes, when converted, then both use the same name', () => {
    const sheet = createScopedSheet(`.x {animation: spin 1s;} ${spin}`)

    expect(sheet.texts()).toEqual(['.x:where(0) {animation: spin-app 1s;}', renamedSpin])
  })

  it('given rules before and after the keyframes, when converted, then both are renamed', () => {
    const sheet = createScopedSheet(`.x {animation-name: spin;} ${spin} .y {animation: 2s linear spin;}`)

    expect(sheet.texts()).toEqual([
      '.x:where(0) {animation-name: spin-app;}',
      renamedSpin,
      '.y:where(0) {animation: 2s linear spin-app;}'
    ])
  })

  it.each([
    ['animation-name: spin, other, spin !important;', 'animation-name: spin-app, other, spin-app !important;'],
    ['animation: spin 1s, 2s ease spin;', 'animation: spin-app 1s, 2s ease spin-app;'],
    ['animation: 1s cubic-bezier(0, 1, 1, 0) spin;', 'animation: 1s cubic-bezier(0, 1, 1, 0) spin-app;'],
    ['animation: spin 1s; animation-name: spin;', 'animation: spin-app 1s; animation-name: spin-app;']
  ])('given %s, when converted, then only the keyframes names change', (declarations, expected) => {
    expect(referencesAfterConversion(declarations)).toBe(`.x:where(0) {${expected}}`)
  })

  it('given a keyframes name used as a function argument, when converted, then the argument is kept', () => {
    const sheet = createScopedSheet('@keyframes end {from {color: red;}} .x {animation: end 1s steps(4, end);}')

    expect(sheet.texts()[1]).toBe('.x:where(0) {animation: end-app 1s steps(4, end);}')
  })

  it('given a keyframes name between other function arguments, when converted, then the argument is kept', () => {
    const sheet = createScopedSheet('@keyframes end {from {color: red;}} .x {animation: end var(--a, end ease);}')

    expect(sheet.texts()[1]).toBe('.x:where(0) {animation: end-app var(--a, end ease);}')
  })

  it('given a property that only ends in animation, when converted, then it is kept', () => {
    expect(referencesAfterConversion('--my-animation: spin;')).toBe('.x:where(0) {--my-animation: spin;}')
  })

  it('given keyframes inside media and layer blocks, when converted, then outer rules use their names', () => {
    const sheet = createScopedSheet(
      '.x {animation: spin 1s, fade 1s;} @media screen {' +
        spin +
        '} @layer base {@keyframes fade {from {color: red;}}}'
    )

    expect(sheet.texts()).toEqual([
      '.x:where(0) {animation: spin-app 1s, fade-app 1s;}',
      `@media screen {${renamedSpin}}`,
      '@layer base {@keyframes fade-app {from {color: red;}}}'
    ])
  })

  it('given keyframes named like a part of the at-keyword, when converted, then only the name changes', () => {
    const sheet = createScopedSheet('.x {animation: frames 1s;} @keyframes frames {from {color: red;}}')

    expect(sheet.texts()).toEqual([
      '.x:where(0) {animation: frames-app 1s;}',
      '@keyframes frames-app {from {color: red;}}'
    ])
  })
})
