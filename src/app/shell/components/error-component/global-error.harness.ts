import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ActivatedRoute, Router } from '@angular/router'
import { TranslateModule, TranslateService } from '@ngx-translate/core'

import { GlobalErrorComponent } from './global-error.component'

export const EN_TRANSLATIONS = {
  GLOBAL_ERROR: { TITLE: 'Something went wrong', DESCRIPTION: 'desc', ERROR_CODE: 'Error code:', ACTION: 'Try again' }
}
export const DE_TRANSLATIONS = {
  GLOBAL_ERROR: {
    TITLE: 'Etwas ist schiefgelaufen',
    DESCRIPTION: 'Beschreibung',
    ERROR_CODE: 'Fehlercode:',
    ACTION: 'Erneut versuchen'
  }
}

let mounted: ComponentFixture<GlobalErrorComponent> | undefined

const DEFAULT_QUERY_PARAMS: Record<string, string> = { err: 'E42' }

export function configureRenderTestBed(queryParams = DEFAULT_QUERY_PARAMS) {
  TestBed.configureTestingModule({
    imports: [GlobalErrorComponent, TranslateModule.forRoot()],
    providers: [
      { provide: Router, useValue: { navigateByUrl: vi.fn() } },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: { get: (key: string) => queryParams[key] ?? null } } }
      }
    ]
  })
}

export function mountRendered() {
  const fixture = TestBed.createComponent(GlobalErrorComponent)
  mounted = fixture
  document.body.appendChild(fixture.nativeElement)
  return fixture
}

export function unmountRendered() {
  mounted?.nativeElement.remove()
  mounted = undefined
}

export function render(lang: 'en' | 'de') {
  configureRenderTestBed()
  const translate = TestBed.inject(TranslateService)
  translate.setTranslation('en', EN_TRANSLATIONS)
  translate.setTranslation('de', DE_TRANSLATIONS)
  translate.use(lang)
  const fixture = mountRendered()
  fixture.detectChanges()
  return fixture
}
