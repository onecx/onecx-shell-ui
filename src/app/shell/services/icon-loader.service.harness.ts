import { TestBed } from '@angular/core/testing'
import { Observable, of } from 'rxjs'

import { FakeTopic } from '@onecx/accelerator'
import { IconService, ThemeService } from '@onecx/angular-integration-interface'
import { IconCache } from '@onecx/integration-interface'

import { IconBffService } from 'src/app/shared/generated'
import { ShellIconLoaderService } from './icon-loader.service'

export type IconMessage = { type: 'IconRequested'; name: string } | { type: 'IconsReceived' }

export const icon = (name: string, size: Partial<IconCache> = {}) => ({ name, body: '<path />', ...size }) as IconCache

interface IconLoaderSetup {
  findIcons: unknown
  currentTheme$?: Observable<unknown>
}

/** Starts the loader on a fake icon topic. Requests are sent once the buffer time has passed. */
export function setupIconLoader({ findIcons, currentTheme$ = of({ name: 'dark' }) }: IconLoaderSetup) {
  const iconTopic = new FakeTopic<IconMessage>()
  const published: IconMessage[] = []
  iconTopic.subscribe((message) => published.push(message))
  TestBed.configureTestingModule({
    providers: [
      { provide: IconService, useValue: { iconTopic } },
      { provide: ThemeService, useValue: { currentTheme$ } },
      { provide: IconBffService, useValue: { findIconsByNamesAndRefId: findIcons } }
    ]
  })
  TestBed.inject(ShellIconLoaderService).init()

  const requestIcons = async (...names: string[]) => {
    names.forEach((name) => iconTopic.publish({ type: 'IconRequested', name }))
    await vi.advanceTimersByTimeAsync(100)
  }
  return { published, requestIcons, iconTopic }
}
