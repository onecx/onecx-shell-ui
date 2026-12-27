import { Component } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Title } from '@angular/platform-browser'
import { provideRouter, Router, Routes, TitleStrategy } from '@angular/router'
import { TranslateService } from '@ngx-translate/core'
import { FakeTopic } from '@onecx/accelerator'
import { AppStateService } from '@onecx/angular-integration-interface'
import { Workspace } from '@onecx/integration-interface'
import { BehaviorSubject, map } from 'rxjs'
import { ShellTitleStrategy } from './shell-title.strategy'

@Component({ template: '' })
class PageStubComponent {}

const routes: Routes = [
  { path: 'about', title: 'PAGE_TITLES.ABOUT', component: PageStubComponent },
  { path: 'untitled', component: PageStubComponent },
  {
    path: 'themes',
    title: 'Theme App',
    children: [
      { path: 'search', title: 'Theme Search', component: PageStubComponent },
      { path: 'detail', component: PageStubComponent }
    ]
  }
]

const MY_WORKSPACE = { displayName: 'My Workspace', workspaceName: 'my-ws' }

describe('ShellTitleStrategy', () => {
  let setTitle: jest.Mock
  let currentWorkspace$: FakeTopic<Workspace>
  let translations$: BehaviorSubject<Record<string, string>>

  const translate = {
    stream: (key: string) => translations$.pipe(map((translations) => translations[key] ?? key))
  }

  const navigate = (url: string) => TestBed.inject(Router).navigateByUrl(url)

  const publishWorkspace = (workspace: Partial<Workspace> | undefined) =>
    currentWorkspace$.publish(workspace as Workspace)

  beforeEach(() => {
    setTitle = jest.fn()
    currentWorkspace$ = new FakeTopic<Workspace>()
    translations$ = new BehaviorSubject<Record<string, string>>({ 'PAGE_TITLES.ABOUT': 'About Shell' })
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: AppStateService, useValue: { currentWorkspace$ } },
        { provide: TitleStrategy, useExisting: ShellTitleStrategy },
        { provide: Title, useValue: { setTitle } },
        { provide: TranslateService, useValue: translate }
      ]
    })
  })

  afterEach(() => TestBed.inject(ShellTitleStrategy).ngOnDestroy())

  it('given a shell page, when navigating to it, then the translated title and the workspace are shown', async () => {
    await publishWorkspace(MY_WORKSPACE)

    await navigate('/about')

    expect(setTitle).toHaveBeenLastCalledWith('About Shell - My Workspace')
  })

  it('given a shell page is open, when the language changes, then the title is translated again', async () => {
    await publishWorkspace(MY_WORKSPACE)
    await navigate('/about')

    translations$.next({ 'PAGE_TITLES.ABOUT': 'Über Shell' })

    expect(setTitle).toHaveBeenLastCalledWith('Über Shell - My Workspace')
  })

  it('given translations are not loaded, when navigating to a shell page, then only the workspace is shown', async () => {
    translations$.next({})
    await publishWorkspace(MY_WORKSPACE)

    await navigate('/about')

    expect(setTitle.mock.calls).toEqual([['My Workspace']])
  })

  it('given translations are loading, when they arrive, then the translated title is shown', async () => {
    translations$.next({})
    await publishWorkspace(MY_WORKSPACE)
    await navigate('/about')

    translations$.next({ 'PAGE_TITLES.ABOUT': 'About Shell' })

    expect(setTitle).toHaveBeenLastCalledWith('About Shell - My Workspace')
  })

  it('given nested route titles, when navigating, then the deepest title is used as is', async () => {
    await publishWorkspace(MY_WORKSPACE)

    await navigate('/themes/search')

    expect(setTitle).toHaveBeenLastCalledWith('Theme Search - My Workspace')
  })

  it('given a leaf route without title, when navigating, then the title of its parent app is used', async () => {
    await publishWorkspace(MY_WORKSPACE)

    await navigate('/themes/detail')

    expect(setTitle).toHaveBeenLastCalledWith('Theme App - My Workspace')
  })

  it('given an empty workspace, when navigating, then only the page title is shown', async () => {
    await publishWorkspace(undefined)

    await navigate('/themes/search')

    expect(setTitle).toHaveBeenLastCalledWith('Theme Search')
  })

  it('given a workspace without displayName, when navigating, then its workspace name is shown', async () => {
    await publishWorkspace({ workspaceName: 'my-ws' })

    await navigate('/themes/search')

    expect(setTitle).toHaveBeenLastCalledWith('Theme Search - my-ws')
  })

  it('given neither route title nor workspace, when navigating, then the title is not blanked', async () => {
    await publishWorkspace(undefined)

    await navigate('/untitled')

    expect(setTitle).not.toHaveBeenCalled()
  })

  it('given no workspace is published yet, when navigating, then the page title is shown without waiting', async () => {
    await navigate('/themes/search')

    expect(setTitle).toHaveBeenLastCalledWith('Theme Search')
  })
})
