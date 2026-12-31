import { inject, Injectable } from '@angular/core'
import { ImageRepositoryService as ImageRepositoryInterface, ThemeService } from '@onecx/angular-integration-interface'
import { catchError, EMPTY, first, from, map, mergeMap, Observable } from 'rxjs'
import { AvailableImageTypes, WorkspaceConfigBffService } from 'src/app/shared/generated'

type ImageUrls = Record<string, string>

@Injectable({ providedIn: 'root' })
export class ImageRepositoryService {
  private readonly imageRepositoryInterface = inject(ImageRepositoryInterface)
  private readonly workspaceConfigBffService = inject(WorkspaceConfigBffService)
  private readonly themeService = inject(ThemeService)

  /**
   * Triggers image loading and publishing asynchronously.
   * Returns immediately (non-blocking).
   */

  public init(): void {
    this.getAvailableImages()
  }

  private getAvailableImages(): void {
    this.themeService.currentTheme$
      .pipe(
        first(),
        map((theme) => theme.name || ''),
        mergeMap((themeName) => this.loadImageUrls(themeName)),
        catchError((err) => {
          console.error('Error: ' + err.message, err)
          return from([{}])
        })
      )
      .subscribe({
        next: (urls) => {
          this.imageRepositoryInterface.imageRepositoryTopic.publish({ images: { ...urls } })
        }
      })
  }

  private loadImageUrls(themeName: string): Observable<ImageUrls> {
    if (!themeName) {
      console.error('Theme name is missing')
      return from(EMPTY)
    }
    return this.workspaceConfigBffService.getAvailableImageTypes(themeName).pipe(
      first(),
      map((res) => this.toImageUrls(themeName, res))
    )
  }

  private toImageUrls(themeName: string, res: AvailableImageTypes): ImageUrls {
    if (!res?.types || !Array.isArray(res.types)) {
      throw new Error('No available image types')
    }
    const urls: ImageUrls = {}
    const availableTypes = res.types as string[]
    availableTypes.forEach((type) => {
      urls[type] = this.constructImagePath(themeName, type)
    })
    return urls
  }

  private constructImagePath(themeName: string, type: string): string {
    return `/shell-bff/workspaceConfig/themes/${encodeURIComponent(themeName)}/images/${encodeURIComponent(type)}`
  }
}
