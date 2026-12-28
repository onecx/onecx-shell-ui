import { TestBed } from '@angular/core/testing'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { provideTranslateService, TranslateService } from '@ngx-translate/core'
import { UserService } from '@onecx/angular-integration-interface'
import { Optimus } from '@openng/optimus-ui/config'
import { Subject } from 'rxjs'

import { AppComponent } from './app.component'

function startApp() {
  const lang$ = new Subject<string>()
  const setTranslation = vi.fn()
  TestBed.configureTestingModule({
    declarations: [AppComponent],
    schemas: [NO_ERRORS_SCHEMA],
    providers: [
      provideTranslateService(),
      { provide: UserService, useValue: { lang$ } },
      { provide: Optimus, useValue: { setTranslation } }
    ]
  })
  const translate = TestBed.inject(TranslateService)
  translate.setTranslation('en', { SHELL: { accept: 'Yes' } })
  translate.setTranslation('de', { SHELL: { accept: 'Ja' } })
  TestBed.createComponent(AppComponent).detectChanges()
  return { lang$, setTranslation, translate }
}

describe('AppComponent', () => {
  const originalLang = document.documentElement.lang

  afterEach(() => (document.documentElement.lang = originalLang))

  it('given the user language, when it changes, then the page and its texts use it', () => {
    const { lang$, translate } = startApp()

    lang$.next('de')

    expect([document.documentElement.lang, translate.instant('SHELL.accept')]).toEqual(['de', 'Ja'])
  })

  it('given the user language, when it changes, then the UI library gets the shell texts of it', () => {
    const { lang$, setTranslation } = startApp()

    lang$.next('de')

    expect(setTranslation).toHaveBeenLastCalledWith({ accept: 'Ja' })
  })

  it('given a started app, when texts of the language are replaced, then the UI library gets them', () => {
    const { lang$, setTranslation, translate } = startApp()
    lang$.next('en')

    translate.setTranslation('en', { SHELL: { accept: 'OK' } })

    expect(setTranslation).toHaveBeenLastCalledWith({ accept: 'OK' })
  })

  it('given no texts for the language, when the fallback language is set, then the UI library gets its texts', () => {
    const { lang$, setTranslation, translate } = startApp()
    lang$.next('fr')

    translate.setFallbackLang('en')

    expect(setTranslation).toHaveBeenLastCalledWith({ accept: 'Yes' })
  })
})
