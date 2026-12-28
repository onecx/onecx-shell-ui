import { CurrentLocationTopic } from '@onecx/integration-interface'

import { constructCurrentUrl, syncHistoryWithLocationTopic } from './history-location-sync.utils'

const originalPushState = history.pushState
const originalReplaceState = history.replaceState
const publish = vi.fn()

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  originalReplaceState.call(history, null, '', '/start')
  syncHistoryWithLocationTopic({ publish } as unknown as CurrentLocationTopic)
})

afterEach(() => {
  history.pushState = originalPushState
  history.replaceState = originalReplaceState
  originalReplaceState.call(history, null, '', '/')
  vi.resetAllMocks()
  vi.restoreAllMocks()
})

it('given a path with query and hash, when the current url is constructed, then it is relative to the deployment', () => {
  originalReplaceState.call(history, null, '', '/admin/page?a=1#top')

  expect(constructCurrentUrl()).toBe('admin/page?a=1#top')
})

describe.each(['pushState', 'replaceState'] as const)('history.%s', (method) => {
  it('given a navigation of a microfrontend, when called, then the location is changed and published', () => {
    history[method]({ page: 1 }, '', '/next')

    expect(location.pathname).toBe('/next')
    expect(publish).toHaveBeenCalledWith({ url: '/next', isFirst: false })
  })

  it('given a navigation of the shell router, when called, then it is neither published nor kept in the state', () => {
    history[method]({ isRouterSync: true, page: 2 }, '', '/synced')

    expect(history.state).toEqual({ page: 2 })
    expect(publish).not.toHaveBeenCalled()
  })

  it('given the navigation id -1, when called, then the navigation is ignored with a warning', () => {
    history[method]({ navigationId: -1 }, '', '/invalid')

    expect(location.pathname).toBe('/start')
    expect(publish).not.toHaveBeenCalled()
    expect(console.warn).toHaveBeenCalledWith(
      'Navigation ID is -1, indicating a potential invalid microfrontend initialization.'
    )
  })
})

it('given a react router initialization, when the state is replaced, then the current url is kept unpublished', () => {
  history.replaceState({ idx: 0 }, '')

  expect(location.pathname).toBe('/start')
  expect(history.state).toEqual({ idx: 0 })
  expect(publish).not.toHaveBeenCalled()
})

it.each([
  { data: { idx: 0 }, url: '/given', path: '/given' },
  { data: { idx: 1 }, url: undefined, path: '/start' },
  { data: { page: 1 }, url: undefined, path: '/start' }
])(
  'given the state $data and the url $url, when the state is replaced, then it is published',
  ({ data, url, path }) => {
    history.replaceState(data, '', url)

    expect(location.pathname).toBe(path)
    expect(publish).toHaveBeenCalledWith({ url, isFirst: false })
  }
)

it('given no state, when a state is pushed, then it throws', () => {
  expect(() => history.pushState(null, '', '/stateless')).toThrow(TypeError)
})

it('given no state, when the state is replaced, then the location is published', () => {
  history.replaceState(null, '', '/stateless')

  expect(publish).toHaveBeenCalledWith({ url: '/stateless', isFirst: false })
})
