import { TestBed } from '@angular/core/testing'
import { TranslateService } from '@ngx-translate/core'
import { Subject, throwError } from 'rxjs'

import {
  configureRenderTestBed,
  DE_TRANSLATIONS,
  EN_TRANSLATIONS,
  mountRendered,
  render,
  unmountRendered
} from './global-error.harness'

afterEach(unmountRendered)

describe('GlobalErrorComponent recovery after errors', () => {
  it('given repeated translation failures, when a later language change succeeds, then the heading updates', () => {
    configureRenderTestBed()
    const translate = TestBed.inject(TranslateService)
    translate.setTranslation('en', EN_TRANSLATIONS)
    translate.setTranslation('de', DE_TRANSLATIONS)
    vi.spyOn(translate, 'getParsedResult').mockReturnValueOnce(throwError(() => new Error('Translation failed')))
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const fixture = mountRendered()
    fixture.detectChanges()
    vi.spyOn(translate, 'getParsedResult').mockReturnValueOnce(throwError(() => new Error('Translation failed again')))
    translate.use('en')

    translate.use('de')
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelector('h1').textContent.trim()).toBe('Etwas ist schiefgelaufen')
    error.mockRestore()
  })

  it('given a pending translation lookup, when the language changes again, then the latest translation remains', () => {
    configureRenderTestBed()
    const translate = TestBed.inject(TranslateService)
    translate.setTranslation('en', EN_TRANSLATIONS)
    translate.setTranslation('de', DE_TRANSLATIONS)
    vi.spyOn(translate, 'getParsedResult').mockReturnValueOnce(throwError(() => new Error('Translation failed')))
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const fixture = mountRendered()
    fixture.detectChanges()
    const pending = new Subject<string>()
    vi.spyOn(translate, 'getParsedResult').mockReturnValueOnce(pending)
    translate.use('en')

    translate.use('de')
    pending.next('Outdated heading')
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelector('h1').textContent.trim()).toBe('Etwas ist schiefgelaufen')
    error.mockRestore()
  })
})

describe('GlobalErrorComponent overlapping language loads', () => {
  it('given another language load is pending, when a cached language is selected, then its heading is shown', () => {
    const fixture = render('en')
    const translate = TestBed.inject(TranslateService)
    const pending = new Subject<typeof EN_TRANSLATIONS>()
    vi.spyOn(translate.currentLoader, 'getTranslation').mockReturnValue(pending)
    translate.use('fr').subscribe({ error: vi.fn() })

    translate.use('de')
    pending.error(new Error('French translation failed'))
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelector('h1').textContent.trim()).toBe('Etwas ist schiefgelaufen')
  })
})

describe('GlobalErrorComponent translation loading', () => {
  it('given fallback translations are loading, when they load, then the heading updates', () => {
    configureRenderTestBed()
    const translate = TestBed.inject(TranslateService)
    translate.setTranslation('de', {})
    translate.use('de')
    const pending = new Subject<typeof EN_TRANSLATIONS>()
    vi.spyOn(translate.currentLoader, 'getTranslation').mockReturnValue(pending)
    translate.setFallbackLang('en')
    const fixture = mountRendered()
    fixture.detectChanges()

    pending.next({ GLOBAL_ERROR: { ...EN_TRANSLATIONS.GLOBAL_ERROR, TITLE: 'Fallback heading' } })
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelector('h1').textContent.trim()).toBe('Fallback heading')
  })

  it('given a fallback is loading, when the language changes before it loads, then the fallback is shown', () => {
    configureRenderTestBed()
    const translate = TestBed.inject(TranslateService)
    translate.setTranslation('de', {})
    translate.setTranslation('fr', {})
    translate.use('de')
    const pending = new Subject<typeof EN_TRANSLATIONS>()
    vi.spyOn(translate.currentLoader, 'getTranslation').mockReturnValue(pending)
    translate.setFallbackLang('en')
    const fixture = mountRendered()
    fixture.detectChanges()
    translate.use('fr')

    pending.next({ GLOBAL_ERROR: { ...EN_TRANSLATIONS.GLOBAL_ERROR, TITLE: 'Fallback heading' } })
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelector('h1').textContent.trim()).toBe('Fallback heading')
  })
})

describe('GlobalErrorComponent translation load errors', () => {
  it('given a translation load fails, when the language becomes available, then the heading updates', () => {
    configureRenderTestBed()
    const translate = TestBed.inject(TranslateService)
    const pending = new Subject<typeof DE_TRANSLATIONS>()
    vi.spyOn(translate.currentLoader, 'getTranslation').mockReturnValue(pending)
    translate.use('de').subscribe({ error: vi.fn() })
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const fixture = mountRendered()
    fixture.detectChanges()
    pending.error(new Error('German translation failed'))

    translate.setTranslation('de', DE_TRANSLATIONS)
    translate.use('de')
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelector('h1').textContent.trim()).toBe('Etwas ist schiefgelaufen')
    expect(error).toHaveBeenCalledWith('Failed to load translation', 'GLOBAL_ERROR.TITLE', expect.any(Error))
    error.mockRestore()
  })

  it('given a language load is pending, when the language changes and the load fails, then the failure is logged', () => {
    configureRenderTestBed()
    const translate = TestBed.inject(TranslateService)
    translate.setTranslation('en', EN_TRANSLATIONS)
    const pending = new Subject<typeof DE_TRANSLATIONS>()
    vi.spyOn(translate.currentLoader, 'getTranslation').mockReturnValue(pending)
    translate.use('de').subscribe({ error: vi.fn() })
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const fixture = mountRendered()
    fixture.detectChanges()
    translate.use('en')

    pending.error(new Error('German translation failed'))
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelector('h1').textContent.trim()).toBe('Something went wrong')
    expect(error).toHaveBeenCalledWith('Failed to load translation', 'GLOBAL_ERROR.TITLE', expect.any(Error))
    error.mockRestore()
  })
})

describe('GlobalErrorComponent unusable translations', () => {
  it('given an empty heading translation, when the page renders, then the English default heading stays', () => {
    configureRenderTestBed()
    const translate = TestBed.inject(TranslateService)
    translate.setTranslation('de', { GLOBAL_ERROR: { ...DE_TRANSLATIONS.GLOBAL_ERROR, TITLE: '' } })
    translate.use('de')

    const fixture = mountRendered()
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelector('h1').textContent.trim()).toBe('Something went wrong')
  })

  it('given the heading key holds a group of texts, when the page renders, then the English default heading stays', () => {
    configureRenderTestBed()
    const translate = TestBed.inject(TranslateService)
    translate.setTranslation('de', { GLOBAL_ERROR: { ...DE_TRANSLATIONS.GLOBAL_ERROR, TITLE: { SHORT: 'Fehler' } } })
    translate.use('de')

    const fixture = mountRendered()
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelector('h1').textContent.trim()).toBe('Something went wrong')
  })
})
