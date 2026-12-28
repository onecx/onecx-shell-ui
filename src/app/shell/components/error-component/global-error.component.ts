import {
  AfterViewInit,
  ChangeDetectionStrategy,
  OnInit,
  Component,
  ElementRef,
  Input,
  OnDestroy,
  ViewChild,
  inject
} from '@angular/core'
import { ActivatedRoute, Router } from '@angular/router'
import { TranslateService, type Translation } from '@ngx-translate/core'
import {
  catchError,
  defer,
  EMPTY,
  ignoreElements,
  isObservable,
  map,
  merge,
  Observable,
  of,
  shareReplay,
  Subscription,
  switchMap
} from 'rxjs'

type Label = 'title' | 'description' | 'errorCode' | 'action'

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
  imports: [],
  selector: 'ocx-shell-error',
  templateUrl: './global-error.component.html',
  styleUrl: './global-error.component.scss'
})
export class GlobalErrorComponent implements AfterViewInit, OnDestroy, OnInit {
  private readonly router = inject(Router)
  private readonly route = inject(ActivatedRoute)
  private readonly translate = inject(TranslateService)
  private readonly subscriptions = new Subscription()

  // English defaults shown while a translation key is not (yet) resolvable, e.g. when the i18n asset failed to load
  title = 'Something went wrong'
  description =
    'The application could not be started. Please try again. If the problem persists, contact your administrator.'
  errorCode = 'Error code:'
  action = 'Try again'

  @ViewChild('heading', { static: true })
  heading?: ElementRef<HTMLElement>

  @Input()
  errCode: string | undefined
  backUrl: string

  constructor() {
    this.errCode = this.route.snapshot.queryParamMap.get('err') || 'E1001_FAILED_START'
    this.backUrl = this.route.snapshot.queryParamMap.get('return') || '/'
  }

  ngOnInit() {
    this.subscriptions.add(this.trackLabel('GLOBAL_ERROR.TITLE', 'title'))
    this.subscriptions.add(this.trackLabel('GLOBAL_ERROR.DESCRIPTION', 'description'))
    this.subscriptions.add(this.trackLabel('GLOBAL_ERROR.ERROR_CODE', 'errorCode'))
    this.subscriptions.add(this.trackLabel('GLOBAL_ERROR.ACTION', 'action'))
  }

  ngOnDestroy() {
    this.subscriptions.unsubscribe()
  }

  ngAfterViewInit() {
    // Move focus to the heading so assistive technology announces the error when the view appears
    this.heading?.nativeElement.focus()
  }

  // keep the English default until a real translation arrives; an unresolvable key resolves back to itself
  private trackLabel(key: string, field: Label): Subscription {
    const changes = merge(this.translate.onLangChange, this.translate.onFallbackLangChange).pipe(
      map(() => this.getCurrentTranslation(key))
    )
    const initial = this.logTranslationErrors(
      key,
      defer(() => this.translate.get(key))
    ).pipe(shareReplay({ bufferSize: 1, refCount: true }))
    const updates = merge(changes, of(initial)).pipe(switchMap((lookup) => this.logTranslationErrors(key, lookup)))
    return merge(initial.pipe(ignoreElements()), updates).subscribe((value) => this.setLabel(field, { key, value }))
  }

  private setLabel(field: Label, { key, value }: { key: string; value: Translation }): void {
    if (typeof value === 'string' && value && value !== key) this[field] = value
  }

  private logTranslationErrors(key: string, lookup: Observable<Translation>): Observable<Translation> {
    return lookup.pipe(
      catchError((err) => {
        console.error('Failed to load translation', key, err)
        return EMPTY
      })
    )
  }

  private getCurrentTranslation(key: string): Observable<Translation> {
    return defer(() => {
      const value = this.translate.getParsedResult(key)
      return isObservable(value) ? value : of(value)
    })
  }

  onGoBack() {
    this.router.navigateByUrl(this.backUrl)
  }

  reload() {
    globalThis.location.reload()
  }
}
