import { RoutesHarness, setupRoutesService } from './routes.service.harness'

describe('RoutesService content visibility', () => {
  let harness: RoutesHarness

  beforeEach(async () => {
    harness = await setupRoutesService()
    harness.router.resetConfig([
      { path: 'page', children: [] },
      { path: 'blocked', canActivate: [() => false], children: [] }
    ])
  })

  it('given no navigation yet, when observed, then the content is shown', () => {
    expect(harness.service.showContent$.getValue()).toBe(true)
  })

  it('given hidden content, when a navigation ends, then the content is shown', async () => {
    harness.service.showContent$.next(false)

    await harness.router.navigateByUrl('/page')

    expect(harness.service.showContent$.getValue()).toBe(true)
  })

  it('given hidden content, when a navigation to the current url is skipped, then the content is shown', async () => {
    await harness.router.navigateByUrl('/page')
    harness.service.showContent$.next(false)

    await harness.router.navigateByUrl('/page')

    expect(harness.service.showContent$.getValue()).toBe(true)
  })

  it('given hidden content, when a navigation is cancelled, then the content stays hidden', async () => {
    harness.service.showContent$.next(false)

    await harness.router.navigateByUrl('/blocked')

    expect(harness.service.showContent$.getValue()).toBe(false)
  })
})
