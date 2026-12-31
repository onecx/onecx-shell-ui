/**
 * Remembers the own properties of the target and returns a function that puts them back.
 * Vitest calls a function returned by `beforeAll` or `beforeEach` after the tests.
 */
export function rememberProperties(target: object, names: string[]) {
  const originals = names.map((name) => ({ name, descriptor: Object.getOwnPropertyDescriptor(target, name) }))
  return () => {
    originals.forEach(({ name, descriptor }) => {
      Reflect.deleteProperty(target, name)
      if (descriptor) Object.defineProperty(target, name, descriptor)
    })
  }
}
