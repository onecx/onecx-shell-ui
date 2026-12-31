import { provideHttpClient } from '@angular/common/http'
import { TestBed } from '@angular/core/testing'
import { TitleStrategy } from '@angular/router'
import { MissingTranslationHandler, TranslateLoader } from '@ngx-translate/core'
import { APP_CONFIG } from '@onecx/angular-integration-interface'
import { MultiLanguageMissingTranslationHandler, OnecxTranslateLoader, SKIP_STYLE_SCOPING } from '@onecx/angular-utils'
import { environment } from 'src/environments/environment'

import { ShellTitleStrategy } from '../services/shell-title.strategy'
import { provideShellUiLibraries } from './ui-library.providers'

const titleStrategy = {}

beforeEach(() => {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideShellUiLibraries(),
      { provide: ShellTitleStrategy, useValue: titleStrategy }
    ]
  })
})

it('given the shell, when titles are updated, then the shell title strategy is used', () => {
  expect(TestBed.inject(TitleStrategy)).toBe(titleStrategy)
})

it('given the shell, when configured, then it skips style scoping and provides the environment', () => {
  expect(TestBed.inject(SKIP_STYLE_SCOPING)).toBe(true)
  expect(TestBed.inject(APP_CONFIG)).toBe(environment)
})

it('given the shell, when translating, then it uses the OneCX loader and missing translation handler', () => {
  expect(TestBed.inject(TranslateLoader)).toBeInstanceOf(OnecxTranslateLoader)
  expect(TestBed.inject(MissingTranslationHandler)).toBeInstanceOf(MultiLanguageMissingTranslationHandler)
})
