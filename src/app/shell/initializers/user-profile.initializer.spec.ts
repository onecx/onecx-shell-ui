import { HttpErrorResponse } from '@angular/common/http'
import { defer, Observable, of, throwError } from 'rxjs'

import { userProfileInitializer } from './user-profile.initializer'

type Dependencies = Parameters<typeof userProfileInitializer>[0]

const response = { userProfile: { userId: 'jane', organization: 'onecx' } }

function setup(profile$: Observable<unknown>) {
  const userProfileBffService = { getUserProfile: vi.fn(() => profile$) }
  const userService = { profile$: { publish: vi.fn() } }
  const appStateService = { isAuthenticated$: { isInitialized: Promise.resolve() } }
  const router = { navigate: vi.fn() }
  const dependencies = { userProfileBffService, userService, appStateService, router } as unknown as Dependencies
  return { dependencies, userService, router }
}

async function initialize(dependencies: Dependencies) {
  const initialization = userProfileInitializer(dependencies)
  await vi.advanceTimersByTimeAsync(5000)
  await initialization
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'log').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('given an available user profile, when initialized, then it is published', async () => {
  const { dependencies, userService, router } = setup(of(response))

  await initialize(dependencies)

  expect(userService.profile$.publish).toHaveBeenCalledWith(expect.objectContaining(response.userProfile))
  expect(router.navigate).not.toHaveBeenCalled()
  expect(console.log).toHaveBeenCalledWith('ORGANIZATION : ', 'onecx')
})

it('given a temporarily failing backend, when initialized, then the profile is published after retrying', async () => {
  const notYet$ = throwError(() => new Error('not yet'))
  const attempt = vi.fn((): Observable<unknown> => of(response))
  attempt.mockReturnValueOnce(notYet$).mockReturnValueOnce(notYet$).mockReturnValueOnce(notYet$)
  const { dependencies, userService } = setup(defer(attempt))

  await initialize(dependencies)

  expect(userService.profile$.publish).toHaveBeenCalledWith(expect.objectContaining(response.userProfile))
})

it('given a profile with locales, when initialized, then it is published with normalized locales', async () => {
  const userProfile = { userId: 'jane', settings: { locales: ['de_DE'], menuMode: 'STATIC' } }
  const received = structuredClone(userProfile)
  const { dependencies, userService } = setup(of({ userProfile: received }))

  await initialize(dependencies)

  expect(userService.profile$.publish).toHaveBeenCalledWith({
    userId: 'jane',
    settings: { locales: ['de_DE', 'de'], menuMode: 'STATIC' }
  })
  expect(received).toEqual(userProfile)
})

it.each([{ settings: undefined }, { settings: {} }])(
  'given an account locale and settings $settings, when initialized, then the locales stay unset for it to apply',
  async (given) => {
    const userProfile = { userId: 'jane', accountSettings: { localeAndTimeSettings: { locale: 'de' } }, ...given }
    const { dependencies, userService } = setup(of({ userProfile: structuredClone(userProfile) }))

    await initialize(dependencies)

    expect(userService.profile$.publish).toHaveBeenCalledWith(userProfile)
  }
)

it.each([{ settings: undefined }, { settings: {}, accountSettings: { localeAndTimeSettings: {} } }])(
  'given a profile with settings $settings and no account locale, when initialized, then the browser locales are published',
  async (given) => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-FR'])
    const { dependencies, userService } = setup(of({ userProfile: { userId: 'jane', ...given } }))

    await initialize(dependencies)

    expect(userService.profile$.publish).toHaveBeenCalledWith({
      ...given,
      userId: 'jane',
      settings: { locales: ['fr-FR', 'fr'] }
    })
  }
)

it('given an unavailable backend, when initialized, then the error page is opened and nothing is published', async () => {
  const unavailable = new HttpErrorResponse({ status: 503, statusText: 'Unavailable', url: '/userProfile' })
  const { dependencies, userService, router } = setup(throwError(() => unavailable))

  await initialize(dependencies)

  expect(router.navigate).toHaveBeenCalledWith(['portal-initialization-error-page'], {
    fragment: expect.stringContaining('503+Unavailable')
  })
  expect(userService.profile$.publish).not.toHaveBeenCalled()
})
