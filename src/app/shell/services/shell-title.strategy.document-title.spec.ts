import { Component } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Title } from '@angular/platform-browser'
import { provideRouter, Router, Routes, TitleStrategy } from '@angular/router'
import { TranslateService } from '@ngx-translate/core'
import { FakeTopic } from '@onecx/accelerator'
import { AppStateServiceMock, provideAppStateServiceMock } from '@onecx/angular-integration-interface/mocks'
import { DocumentTitle, DocumentTitleTopic, Workspace } from '@onecx/integration-interface'
import { of } from 'rxjs'
import { MFE_ROUTE_DATA_KEY } from 'src/app/app.routes'
import { ShellTitleStrategy } from './shell-title.strategy'
import type { Mock } from 'vitest'

const MFE_PATH = '/admin/theme/search'
const OTHER_MFE_PATH = '/admin/theme/detail'
const SHELL_PATH = '/about'

@Component({ template: '' })
class PageStubComponent {}

const routes: Routes = [
  { path: 'about', title: 'PAGE_TITLES.ABOUT', component: PageStubComponent },
  {
    path: 'admin/theme',
    title: 'Theme App',
    data: { [MFE_ROUTE_DATA_KEY]: true },
    children: [
      { path: 'search', component: PageStubComponent },
      { path: 'detail', component: PageStubComponent }
    ]
  }
]

let documentTitleTopic: FakeTopic<DocumentTitle>
let setTitle: Mock

const publish = (documentTitle: DocumentTitle) => documentTitleTopic.publish(documentTitle)

/** The router under test does not change the document location, a browser does */
function navigate(url: string): Promise<boolean> {
  globalThis.history.pushState({}, '', url)
  return TestBed.inject(Router).navigateByUrl(url)
}

async function setup(): Promise<void> {
  setTitle = vi.fn()
  documentTitleTopic = new FakeTopic<DocumentTitle>()
  vi.spyOn(DocumentTitleTopic.prototype, 'subscribe').mockImplementation((next) =>
    documentTitleTopic.asObservable().subscribe((documentTitle) => next?.(documentTitle))
  )
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideAppStateServiceMock(),
      { provide: TitleStrategy, useExisting: ShellTitleStrategy },
      { provide: Title, useValue: { setTitle } },
      { provide: TranslateService, useValue: { stream: (key: string) => of(`translated ${key}`) } }
    ]
  })
  const appState: AppStateServiceMock = TestBed.inject(AppStateServiceMock)
  await appState.currentWorkspace$.publish({ displayName: 'WS' } as Workspace)
  // the app creates the strategy at startup, before any microfrontend publishes a title
  TestBed.inject(ShellTitleStrategy)
}

function tearDown(): void {
  TestBed.inject(ShellTitleStrategy).ngOnDestroy()
  vi.restoreAllMocks()
}

describe('ShellTitleStrategy on microfrontend routes', () => {
  beforeEach(setup)
  afterEach(tearDown)

  it('given a title published for a path, when navigating to that MFE route, then it replaces the route title', async () => {
    await publish({ title: 'Theme Search', path: MFE_PATH })

    await navigate(MFE_PATH)

    expect(setTitle).toHaveBeenLastCalledWith('Theme Search - WS')
  })

  it('given an open MFE route, when its title is published, then the title is updated', async () => {
    await navigate(MFE_PATH)

    await publish({ title: 'Theme Search', path: MFE_PATH })

    expect(setTitle).toHaveBeenLastCalledWith('Theme Search - WS')
  })

  it('given an open MFE route, when a title is published for another path, then the route title is kept', async () => {
    await navigate(MFE_PATH)

    await publish({ title: 'Theme Detail', path: OTHER_MFE_PATH })

    expect(setTitle).toHaveBeenLastCalledWith('Theme App - WS')
  })

  it('given a published title, when a message without title follows, then the route title is used', async () => {
    await navigate(MFE_PATH)
    await publish({ title: 'Theme Search', path: MFE_PATH })

    await publish({ path: MFE_PATH })

    expect(setTitle).toHaveBeenLastCalledWith('Theme App - WS')
  })

  it('given a published title, when navigating to another MFE path, then the stale title is ignored', async () => {
    await navigate(MFE_PATH)
    await publish({ title: 'Theme Search', path: MFE_PATH })

    await navigate(OTHER_MFE_PATH)

    expect(setTitle).toHaveBeenLastCalledWith('Theme App - WS')
  })
})

describe('ShellTitleStrategy with wildcard paths on microfrontend routes', () => {
  beforeEach(setup)
  afterEach(tearDown)

  it('given a published section pattern, when navigating into the section, then the pattern title is used', async () => {
    await publish({ title: 'Themes', path: '/admin/theme/**' })
    await publish({ title: 'Other', path: '/admin/other' })

    await navigate(MFE_PATH)

    expect(setTitle).toHaveBeenLastCalledWith('Themes - WS')
  })

  it('given an exact title and a later pattern, when navigating to the path, then the exact title is used', async () => {
    await publish({ title: 'Theme Search', path: MFE_PATH })
    await publish({ title: 'Themes', path: '/admin/theme/**' })

    await navigate(MFE_PATH)

    expect(setTitle).toHaveBeenLastCalledWith('Theme Search - WS')
  })

  it('given an exact title and a pattern, when the exact title is removed, then the pattern title is used', async () => {
    await publish({ title: 'Themes', path: '/admin/theme/**' })
    await publish({ title: 'Theme Search', path: MFE_PATH })
    await navigate(MFE_PATH)

    await publish({ path: MFE_PATH })

    expect(setTitle).toHaveBeenLastCalledWith('Themes - WS')
  })

  it('given a pattern title, when the pattern is removed, then the route title is used', async () => {
    await publish({ title: 'Themes', path: '/admin/theme/**' })
    await navigate(MFE_PATH)

    await publish({ title: '', path: '/admin/theme/**' })

    expect(setTitle).toHaveBeenLastCalledWith('Theme App - WS')
  })
})

describe('ShellTitleStrategy outside microfrontend routes', () => {
  beforeEach(setup)
  afterEach(tearDown)

  it('given a title published for the current path, when on a shell page, then the shell title is used', async () => {
    await publish({ title: 'Theme Search', path: SHELL_PATH })

    await navigate(SHELL_PATH)

    expect(setTitle).toHaveBeenLastCalledWith('translated PAGE_TITLES.ABOUT - WS')
  })

  it('given the strategy, when it is destroyed, then the document title topic is destroyed', () => {
    const destroy = vi.spyOn(DocumentTitleTopic.prototype, 'destroy')

    TestBed.inject(ShellTitleStrategy).ngOnDestroy()

    expect(destroy).toHaveBeenCalled()
  })
})
