import { ChangeDetectionStrategy, Component, inject, Signal } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { Location } from '@angular/common'
import { ActivatedRoute } from '@angular/router'
import { TranslateModule } from '@ngx-translate/core'
import { map } from 'rxjs'

import { getLocation } from '@onecx/accelerator'

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
  imports: [TranslateModule],
  template: `
    <div class="p-6 flex flex-col gap-8">
      <div>
        <h1 class="md:text-xl text-lg">{{ 'ERROR_PAGE.TITLE' | translate }}</h1>
        <p class="mb-1">{{ 'ERROR_PAGE.DETAILS' | translate }}</p>
        <p>
          <span class="font-bold"> {{ 'ERROR_PAGE.REQUESTED_PAGE' | translate }} </span>
          <i>{{ requestedApplicationPath() }}</i>
        </p>
      </div>
      <button
        class="w-max"
        (click)="onReloadPage()"
        [style.cursor]="'pointer'"
        routerLinkActive="router-link-active"
        [attr.aria-label]="'ERROR_PAGE.ACTION' | translate"
        [attr.title]="'ERROR_PAGE.ACTION.TOOLTIP' | translate"
      >
        {{ 'ERROR_PAGE.ACTION' | translate }}
      </button>
    </div>
  `
})
export class ErrorPageComponent {
  private readonly route: ActivatedRoute = inject(ActivatedRoute)

  // A stream, not the snapshot: the router reuses this page for the next failure. It emits on subscription.
  readonly requestedApplicationPath = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('requestedApplicationPath') ?? ''))
  ) as Signal<string>

  public onReloadPage() {
    const pageLocation = getLocation()
    const reloadBaseUrl = Location.joinWithSlash(pageLocation.origin, pageLocation.deploymentPath)
    const reloadHref = Location.joinWithSlash(reloadBaseUrl, this.requestedApplicationPath())
    globalThis.location.href = reloadHref
  }
}
