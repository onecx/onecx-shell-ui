import {
  alignedVersion,
  givenAllowedPackageGroups,
  givenFooAndBarApp,
  givenInitializedApp,
  loadedScope,
  resetShareStore,
  SharedRegistration
} from './mf-runtime-plugin.fixtures'

describe('mfRuntimePlugin candidate selection', () => {
  beforeEach(async () => {
    await givenAllowedPackageGroups('@onecx primeng rxjs')
    jest.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    jest.restoreAllMocks()
    resetShareStore()
  })

  it.each([
    ['minor', '1.3.0', '1.2.9'],
    ['patch', '1.2.4', '1.2.3']
  ])('given candidates differing in %s, when a package is loaded, then %s is used', (_part, higher, lower) => {
    const plugin = givenFooAndBarApp()

    expect(alignedVersion(plugin, { scope: loadedScope([lower, higher]) })).toBe(higher)
  })

  it.each([
    ['a package is loaded', { loaded: true }],
    ['a package is still loading', { loading: Promise.resolve() }],
    ['a package has a resolved lib', { lib: () => undefined }]
  ])('given a candidate where %s, when it is requested, then the candidate is used', (_state, state) => {
    const registration: SharedRegistration = { from: 'app1', ...state }
    const scope = { '@onecx/foo': { '1.2.0': registration }, '@onecx/bar': { '1.2.0': registration } }

    expect(alignedVersion(givenFooAndBarApp(), { scope })).toBe('1.2.0')
  })

  it.each([
    ['neither loaded, loading nor resolved', { from: 'app1' }],
    ['provided by no app', { loaded: true }]
  ])('given a registration %s, when a package is loaded, then it is ignored', (_state, registration) => {
    const scope = { '@onecx/foo': { '1.2.0': registration }, '@onecx/bar': { '1.2.0': registration } }

    expect(alignedVersion(givenFooAndBarApp(), { scope })).toBe('^1.0.0')
  })

  it('given a newer version of only one package, when it is loaded, then the common version is used', () => {
    const scope = {
      ...loadedScope(['1.1.0', '1.2.0'], ['@onecx/foo']),
      ...loadedScope(['1.1.0'], ['@onecx/bar'])
    }

    expect(alignedVersion(givenFooAndBarApp(), { scope })).toBe('1.1.0')
  })

  it('given no version covering every package, when one is loaded, then the requiredVersion is kept', () => {
    const scope = loadedScope(['1.1.0'], ['@onecx/foo'])

    expect(alignedVersion(givenFooAndBarApp(), { scope })).toBe('^1.0.0')
  })

  it('given candidates of another major only, when a package is loaded, then the requiredVersion is kept', () => {
    expect(alignedVersion(givenFooAndBarApp(), { scope: loadedScope(['2.0.0']) })).toBe('^1.0.0')
  })

  it.each(['primeng/button', 'rxjs'])('given the section of %s, when it is loaded, then it is aligned', (pkgName) => {
    const plugin = givenInitializedApp({ [pkgName]: '^1.0.0' })

    expect(alignedVersion(plugin, { pkgName, scope: loadedScope(['1.2.0'], [pkgName]) })).toBe('1.2.0')
  })

  it('given unscoped packages with a common first segment, when one is loaded, then both must be covered', () => {
    const plugin = givenInitializedApp({ 'primeng/button': '^1.0.0', 'primeng/table': '^1.0.0' })
    const scope = loadedScope(['1.2.0'], ['primeng/button'])

    expect(alignedVersion(plugin, { pkgName: 'primeng/button', scope })).toBe('^1.0.0')
  })
})
