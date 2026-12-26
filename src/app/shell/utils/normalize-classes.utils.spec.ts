import { normalizeClassesToString } from './normalize-classes.utils'

describe('normalizeClassesToString utility', () => {
  it.each([null, undefined])(
    'given %s from an untyped caller, when normalized, then returns an empty string',
    (classes) => {
      // Reflect.apply passes a value outside the declared type, as untyped runtime data can
      expect(Reflect.apply(normalizeClassesToString, undefined, [classes])).toBe('')
    }
  )

  it('given an empty string, when normalized, then returns an empty string', () => {
    expect(normalizeClassesToString('')).toBe('')
  })

  it('given an array of classes, when normalized, then joins them with spaces', () => {
    expect(normalizeClassesToString(['foo', 'bar'])).toBe('foo bar')
  })

  it('given a Set of classes, when normalized, then joins them with spaces', () => {
    expect(normalizeClassesToString(new Set(['foo', 'bar']))).toBe('foo bar')
  })

  it('given an object with truthy and falsy values, when normalized, then keeps only the truthy keys', () => {
    expect(normalizeClassesToString({ foo: true, bar: false, baz: true })).toBe('foo baz')
  })

  it('given an object with only falsy values, when normalized, then returns an empty string', () => {
    expect(normalizeClassesToString({ foo: false, bar: 0, baz: null })).toBe('')
  })

  it('given a string with surrounding whitespace, when normalized, then trims it', () => {
    expect(normalizeClassesToString('  foo   bar  ')).toBe('foo   bar')
  })
})
