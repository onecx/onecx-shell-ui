import { TestBed } from '@angular/core/testing'
import { Observable, of, Subject } from 'rxjs'

import { PermissionsRpcTopic } from '@onecx/integration-interface'

import { PermissionBffService } from 'src/app/shared/generated'
import { PermissionProxyService } from './permission-proxy.service'
import { PermissionsCacheService } from './permissions-cache.service'

jest.mock('@onecx/integration-interface', () => ({ PermissionsRpcTopic: jest.fn() }))

type PermissionsMessage = { appId: string; productName: string; permissions?: string[] }

const request: PermissionsMessage = { appId: 'shell', productName: 'portal' }

function createTopic() {
  const topic = new Subject<PermissionsMessage>()
  let answered: (message: PermissionsMessage) => void = () => undefined
  const answer = new Promise<PermissionsMessage>((resolve) => (answered = resolve))
  const publish = jest.fn((message: PermissionsMessage) => {
    topic.next(message)
    answered(message)
  })
  return Object.assign(topic, { publish, answer })
}

function setup(getPermissions: jest.Mock) {
  const topic = createTopic()
  const topicConstructor = PermissionsRpcTopic as jest.Mock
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
  afterEach(() => jest.restoreAllMocks())

  it('given loadable permissions, when permissions are requested, then they are published as the answer', async () => {
    const getPermissions = jest.fn(() => of({ permissions: ['read'] }))
    const topic = setup(getPermissions)

    topic.next(request)

    await expect(topic.answer).resolves.toEqual({ ...request, permissions: ['read'] })
    expect(getPermissions).toHaveBeenCalledWith(request)
  })

  it('given permission requests that keep failing, when permissions are requested, then an empty answer is published after three retries', async () => {
    let attempts = 0
    const failing = new Observable<never>((subscriber) => {
      attempts++
      subscriber.error(new Error('network error'))
    })
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const topic = setup(jest.fn(() => failing))

    topic.next(request)

    await expect(topic.answer).resolves.toEqual({ ...request, permissions: [] })
    expect(attempts).toBe(4)
    expect(error).toHaveBeenCalledWith('Unable to load permissions for ', 'shell', 'portal')
  })
})
