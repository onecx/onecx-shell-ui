import {
  alignedVersion,
  givenAllowedPackageGroups,
  givenInitializedApp,
  loadedScope,
  resetShareStore
} from './mf-runtime-plugin.fixtures'

const packages = ['@onecx/foo', '@onecx/bar', '@onecx/baz']
const scope = loadedScope(['1.5.0', '2.5.0', '3.5.0'], packages)

function alignedVersionFor(requiredVersions: string[]) {
  const declared = Object.fromEntries(requiredVersions.map((version, index) => [packages[index], version]))
  return alignedVersion(givenInitializedApp(declared), { scope })
}

describe('mfRuntimePlugin required version of a section', () => {
  beforeEach(async () => {
    await givenAllowedPackageGroups('@onecx')
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    resetShareStore()
  })

  it('given one common requiredVersion, when a package is loaded, then that major is used', () => {
    expect(alignedVersionFor(['^2.0.0', '^2.0.0', '^2.0.0'])).toBe('2.5.0')
  })

  it('given different requiredVersions, when a package is loaded, then the most frequent one wins', () => {
    expect(alignedVersionFor(['^2.0.0', '^1.0.0', '^1.0.0'])).toBe('1.5.0')
  })

  it('given equally frequent requiredVersions, when a package is loaded, then the highest one wins', () => {
    expect(alignedVersionFor(['^1.0.0', '^2.0.0'])).toBe('2.5.0')
  })

  it('given the highest requiredVersion declared first, when a package is loaded, then it still wins', () => {
    expect(alignedVersionFor(['^3.0.0', '^1.0.0', '^2.0.0'])).toBe('3.5.0')
  })

  it('given a package without requiredVersion, when a package is loaded, then the declared major is used', () => {
    const declared = { [packages[0]]: '^2.0.0', [packages[1]]: '^2.0.0', [packages[2]]: undefined }

    expect(alignedVersion(givenInitializedApp(declared), { scope })).toBe('2.5.0')
  })

  it.each([
    ['after', ['^1.0.0', undefined]],
    ['before', [undefined, '^1.0.0']]
  ])(
    'given a package without requiredVersion declared %s one with it, when loaded, then the declared major is used',
    (_order, [first, second]) => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const declared = { [packages[0]]: first, [packages[1]]: second }

      expect(alignedVersion(givenInitializedApp(declared), { scope })).toBe('1.5.0')
      expect(error).not.toHaveBeenCalled()
    }
  )

  it('given no major in the requiredVersion, when a package is loaded, then the highest major is used', () => {
    expect(alignedVersionFor(['*'])).toBe('3.5.0')
  })
})
