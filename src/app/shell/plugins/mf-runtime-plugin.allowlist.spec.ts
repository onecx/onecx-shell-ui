import { isPartOfAllowedPackageOrPackageGroupMFPlugin, loadAllowedPackageGroupsForMFPlugin } from './mf-runtime-plugin'
import { environmentResponse, givenAllowedPackageGroups, resetShareStore } from './mf-runtime-plugin.fixtures'

const originalFetch = global.fetch

function isAllowed(pkgName: string): boolean {
  return isPartOfAllowedPackageOrPackageGroupMFPlugin({}, pkgName)
}

describe('mf runtime plugin allowlist', () => {
  beforeEach(() => {
    resetShareStore()
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'debug').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    global.fetch = originalFetch
    resetShareStore()
  })

  it('given a configured environment, when the allowlist is loaded, then assets/env.json is read', async () => {
    global.fetch = vi.fn().mockResolvedValue(environmentResponse('@onecx, primeng   rxjs'))

    await loadAllowedPackageGroupsForMFPlugin()

    expect(global.fetch).toHaveBeenCalledWith(new URL('assets/env.json', document.baseURI))
    expect(['@onecx/foo', 'primeng', 'rxjs'].map(isAllowed)).toEqual([true, true, true])
  })

  it.each([
    ['an empty text', ''],
    ['undefined', undefined],
    ['null', null]
  ])('given %s as setting, when the allowlist is loaded, then no package is allowed', async (_label, setting) => {
    await givenAllowedPackageGroups(setting)

    expect(isAllowed('@onecx/foo')).toBe(false)
  })

  it.each([
    ['undefined', undefined],
    ['a number', 42]
  ])('given %s as setting, when loaded twice, then nothing is allowed or warned', async (_label, setting) => {
    global.fetch = vi.fn().mockResolvedValue(environmentResponse(setting))
    await loadAllowedPackageGroupsForMFPlugin()

    await loadAllowedPackageGroupsForMFPlugin()

    expect(global.fetch).toHaveBeenCalledTimes(1)
    expect(isAllowed('@onecx/foo')).toBe(false)
    expect(console.warn).not.toHaveBeenCalled()
  })

  it('given an error response, when the allowlist is loaded, then nothing is allowed and it warns', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ...environmentResponse('@onecx'), ok: false, status: 500 })

    await loadAllowedPackageGroupsForMFPlugin()

    expect(isAllowed('@onecx/foo')).toBe(false)
    expect(console.warn).toHaveBeenCalledTimes(1)
    expect(console.warn).toHaveBeenCalledWith(
      '[MF][VersionResolver] Could not load allowed package groups from runtime config; no packages will be processed by this plugin until the page is reloaded.',
      new Error('Failed to load runtime environment: 500')
    )
  })

  it('given a failing request, when the allowlist is loaded, then nothing is allowed and it warns', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('network error'))

    await loadAllowedPackageGroupsForMFPlugin()

    expect(isAllowed('@onecx/foo')).toBe(false)
    expect(console.warn).toHaveBeenCalledTimes(1)
  })

  it('given a loaded allowlist, when it is loaded again, then it is not fetched again', async () => {
    global.fetch = vi.fn().mockResolvedValue(environmentResponse('@onecx'))
    await loadAllowedPackageGroupsForMFPlugin()

    await loadAllowedPackageGroupsForMFPlugin()

    expect(global.fetch).toHaveBeenCalledTimes(1)
    expect(console.debug).toHaveBeenCalledWith(
      '[MF][VersionResolver] Allowed package groups already loaded; skipping reload.'
    )
  })

  it.each([
    ['rxjs', 'rxjs'],
    ['@onecx', '@onecx/angular-utils']
  ])('given allowed group %s, when %s is checked, then it is allowed', async (group, pkgName) => {
    await givenAllowedPackageGroups(group)

    expect(isAllowed(pkgName)).toBe(true)
  })

  it('given an allowed group, when a package of another group is checked, then it is not allowed', async () => {
    await givenAllowedPackageGroups('@onecx')

    expect(isAllowed('@angular/core')).toBe(false)
  })

  it('given no loaded allowlist, when a package is checked, then it is not allowed', () => {
    expect(isAllowed('@onecx/foo')).toBe(false)
  })

  it('given only hook arguments, when they are checked, then their package name is used', async () => {
    await givenAllowedPackageGroups('@onecx')

    expect(isPartOfAllowedPackageOrPackageGroupMFPlugin({ pkgName: '@onecx/foo' })).toBe(true)
  })

  it('given arguments without a package name, when they are checked, then they are not allowed', async () => {
    await givenAllowedPackageGroups('@onecx')

    expect(isPartOfAllowedPackageOrPackageGroupMFPlugin({})).toBe(false)
  })

  it.each([
    ['options.name', { options: { name: '@onecx/foo' } }],
    ['name', { name: '@onecx/foo' }],
    ['origin.options.name', { origin: { options: { name: '@onecx/foo' } } }],
    ['origin.name', { origin: { name: '@onecx/foo' } }]
  ])('given arguments naming the package in %s, when they are checked, then they are allowed', async (_label, args) => {
    await givenAllowedPackageGroups('@onecx')

    expect(isPartOfAllowedPackageOrPackageGroupMFPlugin(args)).toBe(true)
  })

  it('given no arguments, when they are checked, then they are not allowed', async () => {
    await givenAllowedPackageGroups('@onecx')

    expect(isPartOfAllowedPackageOrPackageGroupMFPlugin(undefined)).toBe(false)
  })
})
