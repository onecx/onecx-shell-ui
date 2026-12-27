import { EventsTopic } from '@onecx/integration-interface'
import { Subject } from 'rxjs'

import { urlChangeListenerInitializer } from './url-change-listener.initializer'

const events$ = new Subject<{ type: string }>()

jest.mock('@onecx/integration-interface', () => ({ EventsTopic: jest.fn() }))

beforeEach(() => {
  jest.mocked(EventsTopic).mockImplementation(() => ({ pipe: events$.pipe.bind(events$) }) as any)
  history.replaceState(null, '', '/first')
})

afterEach(() => {
  history.replaceState(null, '', '/')
  jest.restoreAllMocks()
})

async function startListening() {
  const router = { navigateByUrl: jest.fn() }
  const currentLocation$ = new Subject<void>()
  const appState = { isAuthenticated$: { isInitialized: Promise.resolve() }, currentLocation$ }
  const topic = { publish: jest.fn() }
  await urlChangeListenerInitializer(router as any, appState as any, topic as any)()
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

it('given an unchanged location, when reported again, then the router does not navigate', async () => {
  const { router, changeLocation } = await startListening()
  changeLocation('/first')

  changeLocation('/first')

  expect(router.navigateByUrl).not.toHaveBeenCalled()
})

it('given a previous history entry, when a revert is requested, then the browser goes back', async () => {
  jest.spyOn(history, 'length', 'get').mockReturnValue(2)
  const back = jest.spyOn(history, 'back').mockImplementation()
  await startListening()

  events$.next({ type: 'revertNavigation' })

  expect(back).toHaveBeenCalled()
})

it('given no previous history entry, when a revert is requested, then it is only logged', async () => {
  jest.spyOn(history, 'length', 'get').mockReturnValue(1)
  const back = jest.spyOn(history, 'back').mockImplementation()
  const log = jest.spyOn(console, 'log').mockImplementation()
  await startListening()

  events$.next({ type: 'revertNavigation' })

  expect(back).not.toHaveBeenCalled()
  expect(log).toHaveBeenCalledWith('No previous route in history.')
})

it('given another event, when received, then the browser does not go back', async () => {
  jest.spyOn(history, 'length', 'get').mockReturnValue(2)
  const back = jest.spyOn(history, 'back').mockImplementation()
  await startListening()

  events$.next({ type: 'somethingElse' })

  expect(back).not.toHaveBeenCalled()
})
