import { TestBed } from '@angular/core/testing'
import { defer, Observable, of, Subject, throwError } from 'rxjs'

import { PermissionsRpcTopic } from '@onecx/integration-interface'

import { PermissionBffService } from 'src/app/shared/generated'
import { PermissionProxyService } from './permission-proxy.service'
import { PermissionsCacheService } from './permissions-cache.service'
import type { Mock } from 'vitest'

vi.mock('@onecx/integration-interface', () => ({ PermissionsRpcTopic: vi.fn() }))

type PermissionsMessage = { appId: string; productName: string; permissions?: string[] }

const request: PermissionsMessage = { appId: 'shell', productName: 'portal' }

function createTopic() {
  const topic = new Subject<PermissionsMessage>()
  let answered: (message: PermissionsMessage) => void = () => undefined
  const answer = new Promise<PermissionsMessage>((resolve) => (answered = resolve))
  const publish = vi.fn((message: PermissionsMessage) => {
    topic.next(message)
    answered(message)
  })
  return Object.assign(topic, { publish, answer })
}

function setup(getPermissions: Mock) {
  const topic = createTopic()
  const topicConstructor = PermissionsRpcTopic as Mock
  topicConstructor.mockImplementation(function () {
    return topic
  })
  TestBed.configureTestingModule({
    providers: [
      PermissionProxyService,
      PermissionsCacheService,
      { provide: PermissionBffService, useValue: { getPermissions } }
    ]
  })
  TestBed.inject(PermissionProxyService).init()
  return topic
}

describe('PermissionProxyService', () => {
  afterEach(() => vi.restoreAllMocks())

  it('given loadable permissions, when permissions are requested, then they are published as the answer', async () => {
    const getPermissions = vi.fn(() => of({ permissions: ['read'] }))
    const topic = setup(getPermissions)

    topic.next(request)

    await expect(topic.answer).resolves.toEqual({ ...request, permissions: ['read'] })
    expect(getPermissions).toHaveBeenCalledWith(request)
  })

  it('given a backend that fails once, when permissions are requested, then they are published after a retry', async () => {
    const send = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new Error('network error')))
      .mockReturnValueOnce(of({ permissions: ['read'] }))
    const topic = setup(vi.fn(() => defer<Observable<{ permissions: string[] }>>(send)))

    topic.next(request)

    await expect(topic.answer).resolves.toEqual({ ...request, permissions: ['read'] })
  })

  it('given a message that already has permissions, when it is published, then it is not answered', () => {
    const getPermissions = vi.fn(() => of({ permissions: ['read'] }))
    const topic = setup(getPermissions)

    topic.next({ ...request, permissions: [] })

    expect(getPermissions).not.toHaveBeenCalled()
    expect(topic.publish).not.toHaveBeenCalled()
  })

  it('given permission requests that keep failing, when permissions are requested, then an empty answer is published after three retries', async () => {
    let attempts = 0
    const failing = new Observable<never>((subscriber) => {
      attempts++
      subscriber.error(new Error('network error'))
    })
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const topic = setup(vi.fn(() => failing))

    topic.next(request)

    await expect(topic.answer).resolves.toEqual({ ...request, permissions: [] })
    expect(attempts).toBe(4)
    expect(error).toHaveBeenCalledWith('Unable to load permissions for ', 'shell', 'portal')
  })

  it('given a failed permission request, when the same app asks again, then the backend is asked again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    // Like the HTTP client, the observable asks the backend on every subscription
    const send = vi.fn().mockReturnValue(throwError(() => new Error('down')))
    const topic = setup(vi.fn(() => defer<Observable<{ permissions: string[] }>>(send)))
    topic.next(request)
    await topic.answer
    send.mockReturnValue(of({ permissions: ['read'] }))

    topic.next(request)

    await vi.waitFor(() => expect(topic.publish).toHaveBeenLastCalledWith({ ...request, permissions: ['read'] }))
  })

  it('given loaded permissions, when the same app asks again, then the cached ones are answered', async () => {
    const getPermissions = vi.fn(() => of({ permissions: ['read'] }))
    const topic = setup(getPermissions)
    topic.next(request)

    topic.next(request)

    expect(topic.publish.mock.calls).toEqual([
      [{ ...request, permissions: ['read'] }],
      [{ ...request, permissions: ['read'] }]
    ])
    expect(getPermissions).toHaveBeenCalledTimes(1)
  })
})
