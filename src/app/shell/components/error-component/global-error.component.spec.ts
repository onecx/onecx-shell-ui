import { ComponentFixture, TestBed } from '@angular/core/testing'
import { Router } from '@angular/router'
import { TranslateService } from '@ngx-translate/core'
import { Observable, throwError } from 'rxjs'

import { GlobalErrorComponent } from './global-error.component'
import { configureRenderTestBed, DE_TRANSLATIONS, mountRendered, render, unmountRendered } from './global-error.harness'

afterEach(() => {
  unmountRendered()
  vi.restoreAllMocks()
})

function renderWithQueryParams(queryParams: Record<string, string>) {
  configureRenderTestBed(queryParams)
  const fixture = mountRendered()
  fixture.detectChanges()
  return fixture
}

function textOf(fixture: ComponentFixture<GlobalErrorComponent>, selector: string) {
  return (fixture.nativeElement as HTMLElement).querySelector(selector)?.textContent?.trim()
}

function silenceConsoleErrors() {
  return vi.spyOn(console, 'error').mockImplementation(() => undefined)
}

function mockFailingTranslationLookup() {
  vi.spyOn(TestBed.inject(TranslateService), 'getParsedResult').mockImplementation(
    (key: string | string[]): Observable<string> => throwError(() => new Error('i18n asset failed to load: ' + key))
  )
}

function renderWithFailingTranslations() {
  configureRenderTestBed()
  mockFailingTranslationLookup()
  const fixture = mountRendered()
  fixture.detectChanges()
  return fixture
}

function expectEnglishDefaults(fixture: ComponentFixture<GlobalErrorComponent>) {
  expect(textOf(fixture, 'h1')).toBe('Something went wrong')
  expect(textOf(fixture, '.pages-description')).toBe(
    'The application could not be started. Please try again. If the problem persists, contact your administrator.'
  )
  expect(textOf(fixture, '.pages-detail span')).toBe('Error code:')
  expect(textOf(fixture, 'button')).toBe('Try again')
  expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('GLOBAL_ERROR')
}

describe('GlobalErrorComponent query parameters', () => {
  it('given an error code parameter, when rendered, then that code is shown', () => {
    const fixture = renderWithQueryParams({ err: 'E1000' })

    expect(textOf(fixture, 'code')).toBe('E1000')
  })

  it('given no error code parameter, when rendered, then the failed start code is shown', () => {
    const fixture = renderWithQueryParams({})

    expect(textOf(fixture, 'code')).toBe('E1001_FAILED_START')
  })

  it('given a return parameter, when going back, then it navigates there', () => {
    const fixture = renderWithQueryParams({ return: '/home' })

    fixture.componentInstance.onGoBack()

    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/home')
  })

  it('given no return parameter, when going back, then it navigates to the root', () => {
    const fixture = renderWithQueryParams({})

    fixture.componentInstance.onGoBack()

    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/')
  })
})

describe('GlobalErrorComponent retry', () => {
  it('given the error view, when the button is clicked, then the page is reloaded', () => {
    const fixture = renderWithQueryParams({})
    const consoleError = silenceConsoleErrors()

    fixture.nativeElement.querySelector('button').click()

    // jsdom cannot replace location.reload, its "not implemented" report is the only trace of a reload
    const reports = consoleError.mock.calls.map(([report]) => String(report))
    expect(reports).toContainEqual(expect.stringContaining('Not implemented: navigation'))
  })
})

describe('GlobalErrorComponent rendering', () => {
  it('given a GLOBAL_ERROR key cannot be resolved, when the view renders, then each text shows its English default', () => {
    configureRenderTestBed()
    const fixture = mountRendered()

    fixture.detectChanges()

    expectEnglishDefaults(fixture)
  })

  it('given translations, when rendered, then there is a level 1 heading, a named button and no own main', () => {
    const fixture = render('en')

    const el: HTMLElement = fixture.nativeElement
    // the shell frame (portal viewport) provides the single main landmark
    expect(el.querySelector('main')).toBeNull()
    expect(el.querySelectorAll('h1')).toHaveLength(1)
    expect(textOf(fixture, 'h1')).toBe('Something went wrong')
    expect(textOf(fixture, 'button')).toBe('Try again')
  })

  it('given German is used, when rendered, then the button name is German', () => {
    const fixture = render('de')

    expect(textOf(fixture, 'button')).toBe('Erneut versuchen')
  })

  it('given German is used, when rendered, then the description and the error code label are German', () => {
    const fixture = render('de')

    expect(textOf(fixture, '.pages-description')).toBe(DE_TRANSLATIONS.GLOBAL_ERROR.DESCRIPTION)
    expect(textOf(fixture, '.pages-detail span')).toBe('Fehlercode:')
  })

  it('given the view appears, when rendered, then the focus is on the heading', () => {
    const fixture = render('en')

    const heading = fixture.nativeElement.querySelector('h1')
    expect(document.activeElement).toBe(heading)
    expect(heading.getAttribute('tabindex')).toBe('-1')
  })

  it('given the application failed, when rendered, then no image is requested', () => {
    const fixture = render('en')

    expect(fixture.nativeElement.querySelector('img')).toBeNull()
  })
})

describe('GlobalErrorComponent failing translation lookups', () => {
  it('given the translation lookup fails, when the view renders, then each text shows its English default', () => {
    silenceConsoleErrors()

    const fixture = renderWithFailingTranslations()

    expectEnglishDefaults(fixture)
  })

  it.each(['TITLE', 'DESCRIPTION', 'ERROR_CODE', 'ACTION'])(
    'given the translation lookup fails, when the view renders, then the failure for %s is logged',
    (label) => {
      const consoleError = silenceConsoleErrors()

      renderWithFailingTranslations()

      expect(consoleError).toHaveBeenCalledWith(
        'Failed to load translation',
        `GLOBAL_ERROR.${label}`,
        expect.any(Error)
      )
    }
  )
})

describe('GlobalErrorComponent lifetime', () => {
  it('given pending translation lookups, when the view is destroyed, then every lookup is released', () => {
    configureRenderTestBed()
    let started = 0
    let released = 0
    vi.spyOn(TestBed.inject(TranslateService), 'get').mockImplementation(
      () =>
        new Observable<string>(() => {
          started++
          return () => released++
        })
    )
    const fixture = mountRendered()
    fixture.detectChanges()

    fixture.destroy()

    expect(started).toBeGreaterThan(0)
    expect(released).toBe(started)
  })
})
