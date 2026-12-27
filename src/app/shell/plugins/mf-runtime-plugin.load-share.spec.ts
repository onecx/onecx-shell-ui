import {
  alignedVersion,
  createPlugin,
  givenAllowedPackageGroups,
  givenFooAndBarApp,
  loadedScope,
  loadRequest,
  resetShareStore
} from './mf-runtime-plugin.fixtures'

describe('mfRuntimePlugin beforeLoadShare', () => {
  beforeEach(async () => {
    await givenAllowedPackageGroups('@onecx')
    jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    jest.restoreAllMocks()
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
})
