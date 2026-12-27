import { Observable, of, throwError } from 'rxjs'

import { userProfileInitializer } from './user-profile.initializer'

const response = { userProfile: { userId: 'jane', organization: 'onecx' } }

function setup(profile$: Observable<unknown>) {
  const userProfileBffService = { getUserProfile: jest.fn(() => profile$) }
  const userService = { profile$: { publish: jest.fn() } }
  const appStateService = { isAuthenticated$: { isInitialized: Promise.resolve() } }
  const router = { navigate: jest.fn() }
  const dependencies = { userProfileBffService, userService, appStateService, router } as any
  return { dependencies, userService, router }
}

async function initialize(dependencies: Parameters<typeof userProfileInitializer>[0]) {
  const initialization = userProfileInitializer(dependencies)
  await jest.advanceTimersByTimeAsync(5000)
  await initialization
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(console, 'log').mockImplementation()
  jest.spyOn(console, 'error').mockImplementation()
})

afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

it('given an available user profile, when initialized, then it is published', async () => {
  const { dependencies, userService, router } = setup(of(response))

  await initialize(dependencies)

  expect(userService.profile$.publish).toHaveBeenCalledWith(response.userProfile)
  expect(router.navigate).not.toHaveBeenCalled()
})

it('given a temporarily failing backend, when initialized, then the profile is published after retrying', async () => {
  let attempts = 0
  const flaky$ = new Observable((subscriber) => {
    if (attempts++ < 3) return subscriber.error(new Error('not yet'))
    subscriber.next(response)
    subscriber.complete()
  })
  const { dependencies, userService } = setup(flaky$)

  await initialize(dependencies)

  expect(userService.profile$.publish).toHaveBeenCalledWith(response.userProfile)
})

it('given an unavailable backend, when initialized, then the error page is opened and nothing is published', async () => {
  const { dependencies, userService, router } = setup(throwError(() => new Error('Profile unavailable')))

  await initialize(dependencies)

  expect(router.navigate).toHaveBeenCalledWith(['portal-initialization-error-page'], {
    fragment: expect.stringContaining('message=Profile+unavailable')
  })
  expect(userService.profile$.publish).not.toHaveBeenCalled()
})
