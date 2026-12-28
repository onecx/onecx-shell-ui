import {
  alignedVersion,
  createPlugin,
  givenAllowedPackageGroups,
  givenInitializedApp,
  loadedScope,
  resetShareStore,
  shareEntry
} from './mf-runtime-plugin.fixtures'

describe('mfRuntimePlugin initialization', () => {
  beforeEach(async () => {
    await givenAllowedPackageGroups('@onecx')
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    resetShareStore()
  })

  it('given the plugin, when it is created, then it has its name and hooks', () => {
    const plugin = createPlugin()

    expect(plugin).toEqual({
      name: 'OneCXModuleFederationPlugin',
      beforeInit: expect.any(Function),
      beforeLoadShare: expect.any(Function),
      errorLoadShare: expect.any(Function)
    })
  })

  it('given shared packages, when an app initializes, then the arguments are returned unchanged', () => {
    const args = { userOptions: { name: 'app2' }, shareInfo: { '@onecx/foo': shareEntry('app2', '^1.0.0') } }

    const result = createPlugin().beforeInit(args)

    expect(result).toBe(args)
    expect(args.shareInfo['@onecx/foo']).toEqual(shareEntry('app2', '^1.0.0'))
  })

  it('given no shared packages, when an app initializes, then nothing is logged', () => {
    createPlugin().beforeInit({ userOptions: { name: 'app2' } })

    expect(console.error).not.toHaveBeenCalled()
    expect(console.warn).not.toHaveBeenCalled()
  })

  it('given an app named only by its origin, when it initializes, then its packages are aligned later', () => {
    const plugin = createPlugin()

    plugin.beforeInit({ origin: { name: 'app2' }, shareInfo: { '@onecx/foo': shareEntry('app2', '^1.0.0') } })

    expect(alignedVersion(plugin, { scope: loadedScope(['1.2.0']) })).toBe('1.2.0')
  })

  it('given a package outside the allowlist, when an app initializes, then it is not checked for a caret', () => {
    givenInitializedApp({ '@angular/core': '1.0.0' })

    expect(console.warn).not.toHaveBeenCalled()
  })

  it('given several registrations of a package, when an app initializes, then its own one counts', () => {
    const plugin = createPlugin()
    const entries = [shareEntry('other-app', '^2.0.0'), shareEntry('app2', '^1.0.0')]

    plugin.beforeInit({ userOptions: { name: 'app2' }, shareInfo: { '@onecx/foo': entries } })

    expect(alignedVersion(plugin, { scope: loadedScope(['1.2.0', '2.0.0']) })).toBe('1.2.0')
  })

  it('given a package registered only by another app, when an app initializes, then it is not aligned', () => {
    const plugin = createPlugin()
    const shareInfo = { '@onecx/foo': [shareEntry('other-app', '^1.0.0')] }

    plugin.beforeInit({ userOptions: { name: 'app2' }, shareInfo })

    expect(alignedVersion(plugin, { scope: loadedScope(['1.2.0']) })).toBe('^1.0.0')
  })

  it('given a requiredVersion without caret, when an app initializes, then a warning names package and app', () => {
    givenInitializedApp({ '@onecx/foo': '1.2.3' })

    expect(console.warn).toHaveBeenCalledWith(
      '[ModuleFederationPlugin] Always use a caret (^) for the "@onecx/foo" shared by "app2". Current version: "1.2.3"'
    )
  })

  it('given unreadable arguments, when an app initializes, then the error is logged and they are returned', () => {
    const args = {
      userOptions: { name: 'app2' },
      get shareInfo(): never {
        throw new Error('boom')
      }
    }

    const result = createPlugin().beforeInit(args)

    expect(result).toBe(args)
    expect(console.error).toHaveBeenCalledWith('[ModuleFederationPlugin] beforeInit error: ', expect.any(Error))
  })

  it('given a package outside the allowlist, when loading it fails, then the failure is logged', () => {
    const args = { pkgName: '@angular/core' }

    const result = createPlugin().errorLoadShare(args)

    expect(result).toBe(args)
    expect(console.error).toHaveBeenCalledWith('[ModuleFederationPlugin] errorLoadShare error: ', args)
  })

  it.each([
    ['no arguments', undefined],
    ['arguments naming no app', { userOptions: {} }]
  ])('given %s, when an app initializes, then no error is logged', (_label, args) => {
    createPlugin().beforeInit(args as object)

    expect(console.error).not.toHaveBeenCalled()
  })

  it.each([
    ['without any registration', undefined],
    ['registered only by another app', [shareEntry('other-app', '^1.0.0')]],
    ['with an empty registration', [undefined]]
  ])('given a package %s, when an app initializes, then its other packages are still aligned', (_label, entries) => {
    const plugin = createPlugin()
    const shareInfo = { '@onecx/bar': entries, '@onecx/foo': shareEntry('app2', '^1.0.0') }

    plugin.beforeInit({ userOptions: { name: 'app2' }, shareInfo })

    expect(alignedVersion(plugin, { scope: loadedScope(['1.2.0']) })).toBe('1.2.0')
    expect(console.error).not.toHaveBeenCalled()
  })

  it('given a registration without shareConfig, when an app initializes, then only a caret warning is logged', () => {
    createPlugin().beforeInit({ userOptions: { name: 'app2' }, shareInfo: { '@onecx/foo': { from: 'app2' } } })

    expect(console.warn).toHaveBeenCalledTimes(1)
    expect(console.error).not.toHaveBeenCalled()
  })
})
