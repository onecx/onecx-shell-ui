import { TestBed } from '@angular/core/testing'
import { TranslateLoader } from '@ngx-translate/core'
import { OnecxTranslateLoader, REMOTE_COMPONENT_CONFIG, TRANSLATION_PATH } from '@onecx/angular-utils'
import { bootstrapRemoteComponent } from '@onecx/angular-webcomponents'
import { ReplaySubject } from 'rxjs'

import { OneCXShellToastComponent } from './shell-toast.component'

vi.mock('@onecx/angular-webcomponents', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@onecx/angular-webcomponents')>()),
  bootstrapRemoteComponent: vi.fn()
}))

it('given the toast, when bootstrapped, then its element is registered with a configuration and its own texts', async () => {
  await import('./shell-toast.component.bootstrap')

  expect(bootstrapRemoteComponent).toHaveBeenCalledExactlyOnceWith(
    OneCXShellToastComponent,
    'ocx-shell-toast-component',
    false,
    expect.any(Array)
  )
  TestBed.configureTestingModule({ providers: vi.mocked(bootstrapRemoteComponent).mock.calls[0][3] })
  expect(TestBed.inject(REMOTE_COMPONENT_CONFIG)).toBeInstanceOf(ReplaySubject)
  expect(TestBed.inject(TranslateLoader)).toBeInstanceOf(OnecxTranslateLoader)
  expect(TestBed.inject(TRANSLATION_PATH)).toContain('assets/i18n/')
})
