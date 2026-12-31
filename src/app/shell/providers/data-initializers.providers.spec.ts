import { PermissionsRpcTopic } from '@onecx/integration-interface'
import { Subject } from 'rxjs'

import { provideDataInitializers } from './data-initializers.providers'
import { bootShell, settle } from '../services/shell-boot.harness'

const permissionRequests = new Subject<{ appId: string; productName: string }>()

vi.mock('@onecx/integration-interface', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@onecx/integration-interface')>()),
  PermissionsRpcTopic: vi.fn()
}))

// lazily imported initializer code must not run after the test environment is gone
afterEach(() => vi.dynamicImportSettled())

beforeEach(() => {
  vi.mocked(PermissionsRpcTopic).mockImplementation(function () {
    return {
      pipe: permissionRequests.pipe.bind(permissionRequests),
      publish: vi.fn()
    } as unknown as PermissionsRpcTopic
  })
  vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => vi.restoreAllMocks())

const boot = (isAuthenticated?: Promise<void>) => bootShell({ providers: [provideDataInitializers()], isAuthenticated })

it('given the shell, when started, then configuration and dynamic content are initialized', async () => {
  const shell = boot()

  expect(shell.configuration.init).toHaveBeenCalled()
  await vi.waitFor(() => expect(document).toHaveProperty('createOnecxElement'))
})

it('given the shell, when permissions are requested, then they are loaded from the backend', async () => {
  const shell = boot()

  permissionRequests.next({ appId: 'app', productName: 'product' })
  await settle()

  expect(shell.requests('permissions')).toHaveLength(1)
})

it('given an authenticated user, when started, then the user profile is published', async () => {
  const shell = boot()
  await settle()

  shell.requests('userProfile')[0].flush({ userProfile: { userId: 'jane' } })
  await shell.done

  expect(shell.userService.profile$.publish).toHaveBeenCalledWith(expect.objectContaining({ userId: 'jane' }))
})

it('given a pending authentication, when started, then the user profile is not requested', async () => {
  const shell = boot(new Promise<void>(() => undefined))
  await settle()

  expect(shell.requests('userProfile')).toEqual([])
})
