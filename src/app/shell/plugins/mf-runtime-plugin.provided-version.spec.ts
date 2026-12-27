import {
  alignedVersion,
  givenAllowedPackageGroups,
  givenFooAndBarApp,
  loadedScope,
  resetShareStore
} from './mf-runtime-plugin.fixtures'

describe('mfRuntimePlugin version provided by the app', () => {
  beforeEach(async () => {
    await givenAllowedPackageGroups('@onecx')
    jest.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    jest.restoreAllMocks()
    resetShareStore()
  })

  it('given a higher provided version, when a package is loaded, then it is kept and a warning is logged', () => {
    const options = { scope: loadedScope(['1.1.0']), providedVersion: '1.5.0' }

    const version = alignedVersion(givenFooAndBarApp(), options)

    expect(version).toBe('^1.0.0')
    expect(console.warn).toHaveBeenCalledWith(
      '[MF][VersionResolver] Skipping alignment for "app2"/"@onecx/foo": the version this app provides ' +
        '(1.5.0) is higher than the best already-loaded candidate (1.1.0); leaving resolution to Module Federation.'
    )
  })

  it('given no provided version, when a package is loaded, then it is aligned without a warning', () => {
    const options = { scope: loadedScope(['1.2.0']), providedVersion: '' }

    const version = alignedVersion(givenFooAndBarApp(), options)

    expect(version).toBe('1.2.0')
    expect(console.warn).not.toHaveBeenCalled()
  })

  it.each([
    ['1.2.3', '1.2.3'],
    ['1.2.3', '1.2.3-beta.1'],
    ['1.2.3+build.5', '1.2.3'],
    ['1.2.3-rc.1+build.5', '1.2.3'],
    ['1', '1.0.0'],
    ['1.x', '1.0.0']
  ])('given provided version %s, when candidate %s is loaded, then both count as equal', (provided, candidate) => {
    const options = { scope: loadedScope([candidate]), providedVersion: provided }

    expect(alignedVersion(givenFooAndBarApp(), options)).toBe(candidate)
  })
})
