import { HTTP_INTERCEPTORS, HttpRequest, HttpResponse } from '@angular/common/http'
import { TestBed } from '@angular/core/testing'
import { TranslateService } from '@ngx-translate/core'
import { DynamicTranslationService, UserService } from '@onecx/angular-integration-interface'
import { REMOTE_COMPONENT_CONFIG } from '@onecx/angular-utils'
import { bootstrapRemoteComponent } from '@onecx/angular-webcomponents'
import { firstValueFrom, NEVER, of, ReplaySubject } from 'rxjs'

import { OneCXShellToastComponent } from './shell-toast.component'
import './shell-toast.component.bootstrap'

vi.mock('@onecx/angular-webcomponents', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@onecx/angular-webcomponents')>()),
  bootstrapRemoteComponent: vi.fn()
}))

const intercepted: string[] = []
/** Only the toast has texts, and only in English. */
const interceptor = {
  intercept: (request: HttpRequest<unknown>) => {
    intercepted.push(request.url)
    const texts = request.url === 'assets/i18n/en.json' ? { TOAST: { CLOSE: 'Close' } } : {}
    return of(new HttpResponse({ body: texts }))
  }
}

/** The toast's own providers, for a user who only prefers German. */
function configureToast() {
  TestBed.configureTestingModule({
    providers: [
      ...vi.mocked(bootstrapRemoteComponent).mock.calls[0][3],
      { provide: HTTP_INTERCEPTORS, useValue: interceptor, multi: true },
      { provide: UserService, useValue: { lang$: NEVER, profile$: of({ settings: { locales: ['de'] } }) } },
      { provide: DynamicTranslationService, useValue: { getTranslations: () => of({}) } }
    ]
  })
}

it('given the toast, when bootstrapped, then its element is registered with a configuration', () => {
  configureToast()

  expect(bootstrapRemoteComponent).toHaveBeenCalledExactlyOnceWith(
    OneCXShellToastComponent,
    'ocx-shell-toast-component',
    false,
    expect.any(Array)
  )
  expect(TestBed.inject(REMOTE_COMPONENT_CONFIG)).toBeInstanceOf(ReplaySubject)
})

it('given a text missing in German, when translated, then the toast loads and uses the English one', async () => {
  configureToast()
  const translate = TestBed.inject(TranslateService)

  translate.use('de')
  const text = await firstValueFrom(translate.get('TOAST.CLOSE'))

  expect(text).toBe('Close')
  expect(intercepted).toEqual(expect.arrayContaining(['assets/i18n/de.json', 'assets/i18n/en.json']))
})
