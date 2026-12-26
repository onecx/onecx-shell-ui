import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ActivatedRoute, Router } from '@angular/router'
import { TranslateModule, TranslateService } from '@ngx-translate/core'
import { Observable, throwError } from 'rxjs'

import { GlobalErrorComponent } from './global-error.component'
import { configureRenderTestBed, mountRendered, render, unmountRendered } from './global-error.harness'

function mockFailingTranslationLookup() {
  const translate = TestBed.inject(TranslateService)
  return jest
    .spyOn(translate, 'getParsedResult')
    .mockImplementation((key: string | string[]): Observable<string> =>
      throwError(() => new Error('i18n asset failed to load: ' + key))
    )
}

function expectEnglishDefaults(fixture: ComponentFixture<GlobalErrorComponent>) {
  const el: HTMLElement = fixture.nativeElement
  expect(el.querySelector('h1')?.textContent?.trim()).toBe('Something went wrong')
  expect(el.querySelector('.pages-description')?.textContent?.trim()).toBe(
    'The application could not be started. Please try again. If the problem persists, contact your administrator.'
  )
  expect(el.querySelector('.pages-detail span')?.textContent?.trim()).toBe('Error code:')
  expect(el.querySelector('button')?.textContent?.trim()).toBe('Try again')
  expect(el.textContent).not.toContain('GLOBAL_ERROR')
}

describe('GlobalErrorComponent', () => {
  it('uses route values, navigates back, and reloads the page', () => {
    const navigateByUrl = jest.fn()
    const jsdomError = jest.spyOn(console, 'error').mockImplementation()
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        { provide: Router, useValue: { navigateByUrl } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: (key: string) => (key === 'err' ? 'E1000' : '/home') } } }
        }
      ]
    })
    const component = TestBed.runInInjectionContext(() => new GlobalErrorComponent())

    component.onGoBack()
    expect(() => component.reload()).not.toThrow()

    expect(component.errCode).toBe('E1000')
    expect(component.backUrl).toBe('/home')
    expect(navigateByUrl).toHaveBeenCalledWith('/home')
    expect(jsdomError).toHaveBeenCalled()
    jsdomError.mockRestore()
  })

  it('uses the fallback route values when query parameters are missing', () => {
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        { provide: Router, useValue: { navigateByUrl: jest.fn() } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => null } } } }
      ]
    })

    const component = TestBed.runInInjectionContext(() => new GlobalErrorComponent())
    expect(component.errCode).toBe('E1001_FAILED_START')
    expect(component.backUrl).toBe('/')
  })
})

describe('GlobalErrorComponent rendering', () => {
  afterEach(unmountRendered)

  it('given a GLOBAL_ERROR key cannot be resolved, when the view renders, then each text shows its English default', () => {
    configureRenderTestBed()
    const fixture = mountRendered()
    fixture.detectChanges()
    expectEnglishDefaults(fixture)
  })

  it('renders no own main landmark, a level 1 heading and a named button', () => {
    const fixture = render('en')
    const el: HTMLElement = fixture.nativeElement
    // the shell frame (portal viewport) provides the single main landmark
    expect(el.querySelector('main')).toBeNull()
    expect(el.querySelectorAll('h1')).toHaveLength(1)
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Something went wrong')
    expect(el.querySelector('button')?.textContent?.trim()).toBe('Try again')
    expect(el.textContent).toContain('E42')
  })

  it('translates the button name to German', () => {
    const fixture = render('de')
    expect(fixture.nativeElement.querySelector('button').textContent.trim()).toBe('Erneut versuchen')
  })

  it('given the translation lookup fails, when the view renders, then each text shows its English default', () => {
    configureRenderTestBed()
    const failingLookup = mockFailingTranslationLookup()
    const jsdomError = jest.spyOn(console, 'error').mockImplementation()
    const fixture = mountRendered()
    fixture.detectChanges()

    expectEnglishDefaults(fixture)
    // the degradation is logged per key instead of reaching the global error handler
    expect(jsdomError).toHaveBeenCalledTimes(4)
    jsdomError.mockRestore()
    failingLookup.mockRestore()
  })

  it('moves focus to the heading and requests no image', () => {
    const fixture = render('en')
    const h1 = fixture.nativeElement.querySelector('h1')
    expect(document.activeElement).toBe(h1)
    expect(h1.getAttribute('tabindex')).toBe('-1')
    expect(fixture.nativeElement.querySelector('img')).toBeNull()
  })
})
