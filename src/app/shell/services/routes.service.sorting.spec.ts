import { createBffRoute, RoutesHarness, setupRoutesService } from './routes.service.harness'

describe('RoutesService route sorting input', () => {
  let harness: RoutesHarness

  beforeEach(async () => {
    harness = await setupRoutesService()
  })

  it('given routes in arbitrary order, when initialized, then the given array keeps its order', async () => {
    const routes = [createBffRoute({ baseUrl: '/a' }), createBffRoute({ baseUrl: '/a/longer' })]
    Object.freeze(routes)

    await harness.service.init(routes)

    expect(routes.map((route) => route.baseUrl)).toEqual(['/a', '/a/longer'])
  })
})
