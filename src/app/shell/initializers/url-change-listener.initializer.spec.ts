import { Router } from '@angular/router'
import { AppStateService } from '@onecx/angular-integration-interface'
import { CurrentLocationTopic, EventsTopic } from '@onecx/integration-interface'
import { Subject } from 'rxjs'

import { urlChangeListenerInitializer } from './url-change-listener.initializer'

const events$ = new Subject<{ type: string }>()

vi.mock('@onecx/integration-interface', () => ({ EventsTopic: vi.fn() }))

beforeEach(() => {
  vi.mocked(EventsTopic).mockImplementation(function () {
    return { pipe: events$.pipe.bind(events$) } as unknown as EventsTopic
  })
  history.replaceState(null, '', '/first')
})

afterEach(() => {
  history.replaceState(null, '', '/')
  vi.restoreAllMocks()
})

async function startListening() {
  const router = { navigateByUrl: vi.fn() }
  const currentLocation$ = new Subject<void>()
  const appState = { isAuthenticated$: { isInitialized: Promise.resolve() }, currentLocation$ }
  const topic = { publish: vi.fn() }
  await urlChangeListenerInitializer(
    router as unknown as Router,
    appState as unknown as AppStateService,
    topic as unknown as CurrentLocationTopic
  )()
  const changeLocation = (path: string) => {
    history.replaceState(null, '', path)
    currentLocation$.next()
  }
  return { router, topic, changeLocation }
}

it('given an authenticated user, when started, then the initial location is published', async () => {
  const { topic } = await startListening()

  expect(topic.publish).toHaveBeenCalledWith({ url: 'first', isFirst: true })
})

it('given the initial location change, when received, then the router does not navigate', async () => {
  const { router, changeLocation } = await startListening()

  changeLocation('/first')

  expect(router.navigateByUrl).not.toHaveBeenCalled()
})

it('given a later location change, when received, then the router follows it as a sync navigation', async () => {
  const { router, changeLocation } = await startListening()
  changeLocation('/first')

  changeLocation('/second')

  expect(router.navigateByUrl).toHaveBeenCalledWith('second', { replaceUrl: true, state: { isRouterSync: true } })
})

it('given a start on the root url, when the location changes first, then the router follows it', async () => {
  history.replaceState(null, '', '/')
  const { router, changeLocation } = await startListening()
  changeLocation('/')

  changeLocation('/second')

  expect(router.navigateByUrl).toHaveBeenCalledWith('second', { replaceUrl: true, state: { isRouterSync: true } })
})

it('given an unchanged location, when reported again, then the router does not navigate', async () => {
  const { router, changeLocation } = await startListening()
  changeLocation('/first')

  changeLocation('/first')

  expect(router.navigateByUrl).not.toHaveBeenCalled()
})

it('given a previous history entry, when a revert is requested, then the browser goes back', async () => {
  vi.spyOn(history, 'length', 'get').mockReturnValue(2)
  const back = vi.spyOn(history, 'back').mockImplementation(() => undefined)
  await startListening()

  events$.next({ type: 'revertNavigation' })

  expect(back).toHaveBeenCalled()
})

it('given no previous history entry, when a revert is requested, then it is only logged', async () => {
  vi.spyOn(history, 'length', 'get').mockReturnValue(1)
  const back = vi.spyOn(history, 'back').mockImplementation(() => undefined)
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
  await startListening()

  events$.next({ type: 'revertNavigation' })

  expect(back).not.toHaveBeenCalled()
  expect(log).toHaveBeenCalledWith('No previous route in history.')
})

it('given another event, when received, then the browser does not go back', async () => {
  vi.spyOn(history, 'length', 'get').mockReturnValue(2)
  const back = vi.spyOn(history, 'back').mockImplementation(() => undefined)
  await startListening()

  events$.next({ type: 'somethingElse' })

  expect(back).not.toHaveBeenCalled()
})
