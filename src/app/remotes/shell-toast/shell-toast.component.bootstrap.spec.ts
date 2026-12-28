import { HTTP_INTERCEPTORS, HttpHandler, HttpRequest } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { TranslateService } from '@ngx-translate/core'
import { DynamicTranslationService, UserService } from '@onecx/angular-integration-interface'
import { REMOTE_COMPONENT_CONFIG } from '@onecx/angular-utils'
import { bootstrapRemoteComponent } from '@onecx/angular-webcomponents'
import { NEVER, of, ReplaySubject } from 'rxjs'

import { OneCXShellToastComponent } from './shell-toast.component'

vi.mock('@onecx/angular-webcomponents', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@onecx/angular-webcomponents')>()),
  bootstrapRemoteComponent: vi.fn()
}))

const intercepted: string[] = []
const interceptor = {
  intercept: (request: HttpRequest<unknown>, next: HttpHandler) => {
    intercepted.push(request.url)
    return next.handle(request)
  }
}

/** The toast's own providers, for a user who prefers German over English. */
async function configureToast() {
  await import('./shell-toast.component.bootstrap')
  TestBed.configureTestingModule({
    providers: [
      ...vi.mocked(bootstrapRemoteComponent).mock.calls[0][3],
      provideHttpClientTesting(),
      { provide: HTTP_INTERCEPTORS, useValue: interceptor, multi: true },
      { provide: UserService, useValue: { lang$: NEVER, profile$: of({ settings: { locales: ['de', 'en'] } }) } },
      { provide: DynamicTranslationService, useValue: { getTranslations: () => of({}) } }
    ]
  })
}

/** Answers the requests for the texts of the toast and its libraries. Only the toast has any. */
function answer(language: string, texts: object) {
  return vi.waitFor(() => {
    const requests = TestBed.inject(HttpTestingController).match(({ url }) => url.endsWith(`/${language}.json`))
    expect(requests).not.toEqual([])
    requests.forEach((request) => request.flush(request.request.url === `assets/i18n/${language}.json` ? texts : {}))
  })
}

it('given the toast, when bootstrapped, then its element is registered with a configuration', async () => {
  await configureToast()

  expect(bootstrapRemoteComponent).toHaveBeenCalledExactlyOnceWith(
    OneCXShellToastComponent,
    'ocx-shell-toast-component',
    false,
    expect.any(Array)
  )
  expect(TestBed.inject(REMOTE_COMPONENT_CONFIG)).toBeInstanceOf(ReplaySubject)
})

it('given a text missing in German, when translated, then the toast loads and uses the English one', async () => {
  await configureToast()
  let text: string | undefined

  TestBed.inject(TranslateService)
    .get('TOAST.CLOSE')
    .subscribe((translated) => (text = translated))
  await answer('de', {})
  await answer('en', { TOAST: { CLOSE: 'Close' } })

  await vi.waitFor(() => expect(text).toBe('Close'))
  expect(intercepted).toEqual(expect.arrayContaining(['assets/i18n/de.json', 'assets/i18n/en.json']))
})
