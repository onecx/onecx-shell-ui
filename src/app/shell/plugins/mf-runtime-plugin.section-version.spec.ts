import {
  alignedVersion,
  givenAllowedPackageGroups,
  givenInitializedApp,
  loadedScope,
  resetShareStore
} from './mf-runtime-plugin.fixtures'

const packages = ['@onecx/foo', '@onecx/bar', '@onecx/baz']
const scope = loadedScope(['1.5.0', '2.5.0', '3.5.0'], packages)

function alignedVersionFor(requiredVersions: (string | undefined)[]) {
  const declared = Object.fromEntries(requiredVersions.map((version, index) => [packages[index], version]))
  return alignedVersion(givenInitializedApp(declared), { scope })
}

describe('mfRuntimePlugin required version of a section', () => {
  beforeEach(async () => {
    await givenAllowedPackageGroups('@onecx')
    jest.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    jest.restoreAllMocks()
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

  it.each(['*', undefined])(
    'given the declared requiredVersion %s without a major, when a package is loaded, then the highest is used',
    (declared) => {
      expect(alignedVersionFor([declared])).toBe('3.5.0')
    }
  )
})
