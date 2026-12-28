import {
  alignedVersion,
  createPlugin,
  givenAllowedPackageGroups,
  givenFooAndBarApp,
  givenInitializedApp,
  loadedScope,
  loadRequest,
  resetShareStore,
  shareEntry
} from './mf-runtime-plugin.fixtures'

describe('mfRuntimePlugin beforeLoadShare', () => {
  beforeEach(async () => {
    await givenAllowedPackageGroups('@onecx')
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    resetShareStore()
  })

  it('given a loaded candidate, when a package is loaded, then the returned arguments require it', () => {
    const args = loadRequest({ scope: loadedScope(['1.2.0']) })

    const result = givenFooAndBarApp().beforeLoadShare(args)

    expect(result).toBe(args)
    expect(args.shareInfo.shareConfig.requiredVersion).toBe('1.2.0')
  })

  it('given an origin without options, when a package is loaded, then it is aligned', () => {
    const args = loadRequest({ scope: loadedScope(['1.2.0']) })
    const origin = { name: 'app2', shareScopeMap: args.origin.shareScopeMap }

    givenFooAndBarApp().beforeLoadShare({ ...args, origin })

    expect(args.shareInfo.shareConfig.requiredVersion).toBe('1.2.0')
  })

  it('given an aligned section, when newer versions appear, then later packages keep the first choice', () => {
    const plugin = givenFooAndBarApp()
    alignedVersion(plugin, { scope: loadedScope(['1.2.0']) })

    const version = alignedVersion(plugin, { pkgName: '@onecx/bar', scope: loadedScope(['1.2.0', '1.3.0']) })

    expect(version).toBe('1.2.0')
  })

  it('given no candidate yet, when one appears later, then the next load is aligned', () => {
    const plugin = givenFooAndBarApp()
    const first = alignedVersion(plugin, {})

    const second = alignedVersion(plugin, { scope: loadedScope(['1.2.0']) })

    expect([first, second]).toEqual(['^1.0.0', '1.2.0'])
  })

  it('given a skipped alignment, when the next package is loaded, then it is decided and warned again', () => {
    const plugin = givenFooAndBarApp()
    const scope = loadedScope(['1.1.0'])
    alignedVersion(plugin, { scope, providedVersion: '1.5.0' })

    const version = alignedVersion(plugin, { pkgName: '@onecx/bar', scope, providedVersion: '1.5.0' })

    expect(version).toBe('^1.0.0')
    expect(console.warn).toHaveBeenCalledTimes(2)
  })

  it('given a package the app did not declare, when it is loaded, then its requiredVersion is kept', () => {
    const scope = loadedScope(['1.2.0'], ['@onecx/foo', '@onecx/bar', '@onecx/baz'])

    expect(alignedVersion(givenFooAndBarApp(), { pkgName: '@onecx/baz', scope })).toBe('^1.0.0')
  })

  it.each(['1.0.0', '~1.0.0', '', false] as const)(
    'given requiredVersion %s without caret, when a package is loaded, then it is kept',
    (requiredVersion) => {
      const options = { scope: loadedScope(['1.2.0']), requiredVersion }

      expect(alignedVersion(givenFooAndBarApp(), options)).toBe(requiredVersion)
    }
  )

  it('given a package outside the allowlist, when it is loaded, then its requiredVersion is kept', () => {
    const scope = loadedScope(['1.2.0'], ['@angular/core'])

    expect(alignedVersion(givenFooAndBarApp(), { pkgName: '@angular/core', scope })).toBe('^1.0.0')
  })

  it('given an app that never initialized, when a package is loaded, then its requiredVersion is kept', () => {
    expect(alignedVersion(createPlugin(), { scope: loadedScope(['1.2.0']) })).toBe('^1.0.0')
  })

  it('given no share scope name, when a package is loaded, then its requiredVersion is kept', () => {
    const args = loadRequest({ scope: loadedScope(['1.2.0']) })
    args.shareInfo.scope = []

    givenFooAndBarApp().beforeLoadShare(args)

    expect(args.shareInfo.shareConfig.requiredVersion).toBe('^1.0.0')
    expect(console.error).not.toHaveBeenCalled()
  })

  it('given an origin without a share scope map, when a package is loaded, then nothing fails', () => {
    const args = { ...loadRequest(), origin: { name: 'app2' } }

    givenFooAndBarApp().beforeLoadShare(args)

    expect(args.shareInfo.shareConfig.requiredVersion).toBe('^1.0.0')
    expect(console.error).not.toHaveBeenCalled()
  })

  it('given unreadable arguments, when a package is loaded, then the error is logged and they are returned', () => {
    const args = {
      pkgName: '@onecx/foo',
      get shareInfo(): never {
        throw new Error('boom')
      }
    }

    const result = createPlugin().beforeLoadShare(args)

    expect(result).toBe(args)
    expect(console.error).toHaveBeenCalledWith('[ModuleFederationPlugin] beforeLoadShare error: ', expect.any(Error))
  })

  it('given a two digit major, when a package is loaded, then a candidate of that major is required', () => {
    const plugin = givenInitializedApp({ '@onecx/foo': '^10.0.0' })
    const options = { scope: loadedScope(['10.2.0']), providedVersion: '10.0.0', requiredVersion: '^10.0.0' }

    expect(alignedVersion(plugin, options)).toBe('10.2.0')
  })

  it('given a required major 0, when only a newer major is loaded, then the requiredVersion is kept', () => {
    const plugin = givenInitializedApp({ '@onecx/foo': '^0.0.0' })
    const options = { scope: loadedScope(['1.2.0']), providedVersion: '0.0.0', requiredVersion: '^0.0.0' }

    expect(alignedVersion(plugin, options)).toBe('^0.0.0')
  })

  it('given a declared package that nobody registered, when a package is loaded, then nothing fails', () => {
    const version = alignedVersion(givenFooAndBarApp(), { scope: loadedScope(['1.2.0'], ['@onecx/foo']) })

    expect(version).toBe('^1.0.0')
    expect(console.error).not.toHaveBeenCalled()
  })

  it('given an empty registration, when a package is loaded, then the other candidates still count', () => {
    const scope = loadedScope(['1.2.0'])
    Object.assign(scope['@onecx/foo'], { '1.3.0': undefined })

    expect(alignedVersion(givenFooAndBarApp(), { scope })).toBe('1.2.0')
  })

  it('given packages of two sections, when they are loaded, then each section is aligned on its own', async () => {
    await givenAllowedPackageGroups('@onecx, @angular')
    const plugin = givenInitializedApp({ '@onecx/foo': '^1.0.0', '@angular/core': '^2.0.0' })
    const scope = { ...loadedScope(['1.2.0'], ['@onecx/foo']), ...loadedScope(['2.3.0'], ['@angular/core']) }

    const versions = [
      alignedVersion(plugin, { scope }),
      alignedVersion(plugin, { pkgName: '@angular/core', scope, providedVersion: '2.0.0', requiredVersion: '^2.0.0' })
    ]

    expect(versions).toEqual(['1.2.0', '2.3.0'])
  })

  it('given a package outside the allowlist, when it is loaded first, then it does not decide the section', async () => {
    await givenAllowedPackageGroups('@onecx/foo')
    const plugin = givenInitializedApp({ '@onecx/foo': '^1.0.0' })
    const scope = {
      ...loadedScope(['1.1.0', '1.2.0'], ['@onecx/foo']),
      ...loadedScope(['1.1.0'], ['@onecx/baz'])
    }
    alignedVersion(plugin, { pkgName: '@onecx/baz', scope })

    expect(alignedVersion(plugin, { scope })).toBe('1.2.0')
  })

  it.each([
    ['an origin', { pkgName: '@onecx/foo', shareInfo: { scope: ['default'] } }],
    ['shared package information', { pkgName: '@onecx/foo', origin: { name: 'app2' } }],
    ['a share config', { pkgName: '@onecx/foo', origin: { name: 'app2' }, shareInfo: { scope: ['default'] } }]
  ])('given arguments without %s, when a package is loaded, then nothing fails', (_label, args) => {
    givenFooAndBarApp().beforeLoadShare(args)

    expect(console.error).not.toHaveBeenCalled()
  })

  it('given a section no app declared, when its package is loaded, then nothing fails', () => {
    alignedVersion(createPlugin(), { scope: loadedScope(['1.2.0']) })

    expect(console.error).not.toHaveBeenCalled()
  })

  it('given no share scope name, when a package is loaded, then the unnamed share scope is used', () => {
    const args = loadRequest()
    args.shareInfo.scope = []
    args.origin.shareScopeMap = Object.fromEntries([['', loadedScope(['1.2.0'])]]) as typeof args.origin.shareScopeMap

    givenFooAndBarApp().beforeLoadShare(args)

    expect(args.shareInfo.shareConfig.requiredVersion).toBe('1.2.0')
  })

  it('given an app without a name, when a package is loaded without an origin, then nothing fails', () => {
    const plugin = createPlugin()
    plugin.beforeInit({ shareInfo: { '@onecx/foo': shareEntry(undefined, '^1.0.0') } })
    const { pkgName, shareInfo } = loadRequest()

    plugin.beforeLoadShare({ pkgName, shareInfo })

    expect(console.error).not.toHaveBeenCalled()
  })
})
