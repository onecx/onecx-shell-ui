import { HttpErrorResponse } from '@angular/common/http'
import { Router } from '@angular/router'

import { initializationErrorHandler } from './initialization-error-handler.utils'

const navigate = vi.fn()
const router = { navigate } as unknown as Router

function redirectedParams() {
  return new URLSearchParams(navigate.mock.calls[0][1].fragment)
}

beforeEach(() => {
  navigate.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => vi.restoreAllMocks())

it('given an error event, when handled, then it is logged and its message is shown on the error page', () => {
  const errorEvent = new ErrorEvent('Network error', { error: { message: 'A network error has occurred' } })

  initializationErrorHandler(errorEvent, router)

  expect(console.error).toHaveBeenCalledWith(errorEvent)
  expect(navigate).toHaveBeenCalledWith(['portal-initialization-error-page'], expect.anything())
  expect(redirectedParams().get('message')).toBe('A network error has occurred')
})

it('given an error event without an error object, when handled, then the event message is shown', () => {
  initializationErrorHandler(new ErrorEvent('error', { message: 'Script error.' }), router)

  expect(redirectedParams().get('message')).toBe('Script error.')
})

it('given an http error with problem details, when handled, then the details are passed to the error page', () => {
  const error = {
    detail: 'Detail message',
    errorCode: '404',
    invalidParams: [{ name: 'param1', message: 'Invalid' }],
    params: [
      { key: 'key1', value: 'value1' },
      { key: 'key2', value: 'value2' }
    ]
  }
  const response = new HttpErrorResponse({ error, status: 404, statusText: 'Not Found', url: 'http://example.com' })

  initializationErrorHandler(response, router)

  expect(Object.fromEntries(redirectedParams())).toEqual({
    message: response.message,
    requestedUrl: window.location.href,
    detail: 'Detail message',
    errorCode: '404',
    invalidParams: '[param1: Invalid]',
    params: '[key1: value1,key2: value2]'
  })
})

it('given an error, when handled, then its message is passed to the error page', () => {
  initializationErrorHandler(new Error('Broken'), router)

  expect(redirectedParams().get('message')).toBe('Broken')
})

it('given an unknown error value, when handled, then the error page is opened with empty details', () => {
  initializationErrorHandler({ anything: 'Unknown error' }, router)

  expect(Object.fromEntries(redirectedParams())).toEqual({
    message: '',
    requestedUrl: window.location.href,
    detail: '',
    errorCode: '',
    invalidParams: '',
    params: ''
  })
})

it('given the error page is already open, when handled, then it does not redirect again', () => {
  const originalUrl = window.location.href
  window.history.replaceState(null, '', '/portal-initialization-error-page')

  initializationErrorHandler(new Error('already redirected'), router)
  window.history.replaceState(null, '', originalUrl)

  expect(navigate).not.toHaveBeenCalled()
})
