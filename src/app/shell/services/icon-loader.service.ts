import { HttpErrorResponse } from '@angular/common/http'
import { inject, Injectable } from '@angular/core'
import { bufferTime, filter, firstValueFrom, map, mergeMap } from 'rxjs'
import { generateClassName, IconRequested, IconCache } from '@onecx/integration-interface'
import { IconService as IconServiceInterface, ThemeService } from '@onecx/angular-integration-interface'
import { IconBffService } from 'src/app/shared/generated'
import { ensureProperty } from '@onecx/accelerator'

@Injectable({ providedIn: 'root' })
export class ShellIconLoaderService {
  private themeRefPromise?: Promise<string | undefined>

  private readonly iconService = inject(IconServiceInterface)
  private readonly iconBffService = inject(IconBffService)
  private readonly themeService = inject(ThemeService)
  private readonly DEFAULT_ICON_SIZE = 16

  init(): void {
    this.themeRefPromise = firstValueFrom(this.themeService.currentTheme$)
      .then((t) => this.themeReference(t?.name))
      .catch((err) => {
        console.error('Error fetching current theme during initialization:', err)
        return undefined
      })

    this.iconService.iconTopic
      .pipe(
        filter((m): m is IconRequested => m.type === 'IconRequested'),
        bufferTime(100),
        filter((icons) => icons.length > 0),
        map((messages) => messages.map((m) => m.name)),
        mergeMap((iconNames: string[]) => this.loadIcons(iconNames))
      )
      .subscribe()
  }

  /** Without a reference no icon can ever be requested, so this is reported once. */
  private themeReference(name?: string): string | undefined {
    if (!name) console.error('No theme reference ID available for icon requests')
    return name
  }

  private async loadIcons(iconNames: string[]) {
    const g = ensureProperty(globalThis, ['onecxIcons'], {})
    const missingIcons = iconNames.filter((name: string) => g.onecxIcons[name] === undefined)

    if (missingIcons.length === 0) return

    const failedIcons = await this.loadMissingIcons(missingIcons)
    // Resolves once the announcement is delivered, so waiting applications have seen the missing icons
    await this.iconService.iconTopic.publish({ type: 'IconsReceived' })
    this.forgetIcons(failedIcons)
  }

  /** Returns the icons whose request failed and may succeed later. */
  private async loadMissingIcons(missingIcons: string[]): Promise<string[]> {
    const response = await this.fetchIcons(missingIcons)
    this.cacheIcons(missingIcons, response?.icons)
    return response ? [] : missingIcons
  }

  /** `undefined` means that the request is worth repeating. */
  private async fetchIcons(names: string[]): Promise<{ icons?: IconCache[] } | undefined> {
    try {
      const refId = await this.themeRefPromise
      if (!refId) return {}
      const res = await firstValueFrom(this.iconBffService.findIconsByNamesAndRefId(refId, { names }))
      return { ...res }
    } catch (err) {
      console.error('Error loading missing icons:', err)
      return this.isRejectedRequest(err) ? {} : undefined
    }
  }

  /** The backend refuses the request itself; timeouts and throttling pass. */
  private isRejectedRequest(error: unknown): boolean {
    if (!(error instanceof HttpErrorResponse)) return false
    return error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429
  }

  private cacheIcons(names: string[], icons?: IconCache[]): void {
    const iconMap = new Map(icons?.map((i) => [i.name, i]))
    const style = this.ensureGlobalStyle()
    names.forEach((name) => {
      ensureProperty(globalThis, ['onecxIcons', name], this.styledIcon(name, style, iconMap.get(name)))
    })
  }

  /** An icon that cannot be styled counts as missing and must not stop the other icons. */
  private styledIcon(name: string, style: HTMLStyleElement, icon?: IconCache): IconCache | null {
    try {
      if (icon?.body) this.injectCss(name, icon, style)
      return icon ?? null
    } catch (err) {
      console.error('Error styling the icon', name, err)
      return null
    }
  }

  /** Requesting an icon leaves an empty entry behind, which would keep applications from asking again. */
  private forgetIcons(names: string[]): void {
    const cache = globalThis.onecxIcons as Record<string, unknown>
    names.forEach((name) => delete cache[name])
  }

  private ensureGlobalStyle(): HTMLStyleElement {
    const styleId = 'onecx-icons-css'
    let style = document.getElementById(styleId) as HTMLStyleElement
    if (!style) {
      style = document.createElement('style')
      style.id = styleId
      document.head.appendChild(style)
    }
    return style
  }

  private injectCss(iconName: string, icon: IconCache, style: HTMLStyleElement): void {
    const width = icon.width ?? this.DEFAULT_ICON_SIZE
    const height = icon.height ?? this.DEFAULT_ICON_SIZE
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">` +
      `${icon.body}</svg>`
    const encoded = this.toBase64(svg)

    style.textContent += `
    ${this.getSvgCss(iconName, encoded)}
    ${this.getBackgroundCss(iconName, encoded)}
    ${this.getBackgroundBeforeCss(iconName, encoded)}
  `
  }

  /** `btoa` accepts Latin1 only, so the UTF-8 bytes are encoded. */
  private toBase64(svg: string): string {
    const bytes = encodeURIComponent(svg).replaceAll(/%([0-9A-F]{2})/g, (_, hex) =>
      String.fromCodePoint(Number.parseInt(hex, 16))
    )
    return btoa(bytes)
  }

  private getBackgroundBeforeCss(iconName: string, encoded: string): string {
    const className = generateClassName(iconName, 'background-before')
    return `.${className}{
                    display:inline-flex;
                }
            .${className}::before{
                content:'';
                display:inline-block;
                width:1em;
                height:1em;
                background:url("data:image/svg+xml;base64,${encoded}") center/contain no-repeat;
            }`
  }

  private getBackgroundCss(iconName: string, encoded: string): string {
    const className = generateClassName(iconName, 'background')
    return `.${className}{
                    display:inline-block;
                    width:1em;
                    height:1em;
                    background:url("data:image/svg+xml;base64,${encoded}") center/contain no-repeat;
                }`
  }

  private getSvgCss(iconName: string, encoded: string): string {
    const className = generateClassName(iconName, 'svg')
    return `.${className}{
                    display:inline-block;
                    width:1em;
                    height:1em;
                    --onecx-icon:url("data:image/svg+xml;base64,${encoded}");
                    mask:var(--onecx-icon) no-repeat center/contain;
                    -webkit-mask:var(--onecx-icon) no-repeat center/contain;
                    background-color:currentColor;
                }`
  }
}
