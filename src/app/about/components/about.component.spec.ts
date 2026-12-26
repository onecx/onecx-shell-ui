import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslateModule } from '@ngx-translate/core'

import { AboutComponent } from './about.component'

interface SharedPackage {
  from: string
  eager: boolean
  loaded?: number
  useIn?: string[]
}

type ShareScopeMap = Record<string, Record<string, Record<string, SharedPackage>>>

const MISSING_SCOPE_MAP_WARNING =
  'onecx_shell_ui shareScopeMap not found. Supported Angular versions cannot be determined.'

const loader = (major: number): SharedPackage => ({ from: `onecx-angular-${major}-loader`, eager: false })

function provideFederationInstances(instances: { name: string; shareScopeMap: ShareScopeMap }[]) {
  Reflect.set(globalThis, '__FEDERATION__', { __INSTANCES__: instances })
}

function provideAngularCore(versions: Record<string, SharedPackage>) {
  provideFederationInstances([{ name: 'onecx_shell_ui', shareScopeMap: { default: { '@angular/core': versions } } }])
}

describe('AboutComponent', () => {
  let fixture: ComponentFixture<AboutComponent>
  let component: AboutComponent
  let originalFederation: unknown

  const listedVersions = () => component.supportedAngularVersions.map((entry) => entry.version)

  beforeEach(async () => {
    originalFederation = Reflect.get(globalThis, '__FEDERATION__')
    Reflect.deleteProperty(globalThis, '__FEDERATION__')

    await TestBed.configureTestingModule({
      imports: [AboutComponent, TranslateModule.forRoot()]
    }).compileComponents()

    fixture = TestBed.createComponent(AboutComponent)
    component = fixture.componentInstance
  })

  afterEach(() => {
    Reflect.set(globalThis, '__FEDERATION__', originalFederation)
    jest.restoreAllMocks()
  })

  it('given loader packages in several share scopes, when initialized, then lists each version with its details', () => {
    provideFederationInstances([
      {
        name: 'onecx_shell_ui',
        shareScopeMap: {
          default: { '@angular/core': { '18.2.14': { ...loader(18), loaded: 1 } } },
          otherScope: { '@angular/core': { '21.0.0': loader(21) } }
        }
      }
    ])

    fixture.detectChanges()

    expect(component.supportedAngularVersions).toEqual([
      { name: 'Angular 18', version: '18.2.14', from: loader(18).from, eager: false, loaded: 1, shareScope: 'default' },
      {
        name: 'Angular 21',
        version: '21.0.0',
        from: loader(21).from,
        eager: false,
        loaded: 0,
        shareScope: 'otherScope'
      }
    ])
  })

  it('given supported versions, when rendered, then shows one list item per version', () => {
    provideAngularCore({ '18.2.14': loader(18), '19.2.17': loader(19) })

    fixture.detectChanges()

    const items = Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('li'))
    expect(items.map((item) => item.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Angular 18: Version 18.2.14',
      'Angular 19: Version 19.2.17'
    ])
  })

  it('given a loader name with underscores, when initialized, then lists its version', () => {
    provideAngularCore({ '19.2.17': { from: 'onecx_angular_19_loader', eager: false } })

    fixture.detectChanges()

    expect(listedVersions()).toEqual(['19.2.17'])
  })

  it('given a source marked with the preloader character, when initialized, then lists the source without it', () => {
    provideAngularCore({ '18.2.14': { from: `${String.fromCodePoint(0x10ffff)}${loader(18).from}`, eager: false } })

    fixture.detectChanges()

    expect(component.supportedAngularVersions.map((entry) => entry.from)).toEqual([loader(18).from])
  })

  it('given a package from another microfrontend, when initialized, then omits it', () => {
    provideAngularCore({ '18.2.12': { from: 'onecx-workspace-ui', eager: false }, '18.2.14': loader(18) })

    fixture.detectChanges()

    expect(listedVersions()).toEqual(['18.2.14'])
  })

  it('given a shell package with a consumer, when initialized, then lists its version', () => {
    provideAngularCore({ '21.0.0': { from: 'onecx_shell_ui', eager: false, useIn: ['consumer1'] } })

    fixture.detectChanges()

    expect(listedVersions()).toEqual(['21.0.0'])
  })

  it.each([{ useIn: undefined }, { useIn: [] }])(
    'given a shell package with consumers $useIn, when initialized, then omits it',
    ({ useIn }) => {
      provideAngularCore({ '21.0.0': { from: 'onecx_shell_ui', eager: false, useIn } })

      fixture.detectChanges()

      expect(listedVersions()).toEqual([])
    }
  )

  it('given a share scope without Angular, when initialized, then lists only the Angular versions', () => {
    provideFederationInstances([
      {
        name: 'onecx_shell_ui',
        shareScopeMap: {
          react: { react: { '19.0.0': { from: 'onecx-react-19-loader', eager: false } } },
          default: { '@angular/core': { '18.2.14': loader(18) } }
        }
      }
    ])

    fixture.detectChanges()

    expect(listedVersions()).toEqual(['18.2.14'])
  })

  it('given no module federation runtime, when initialized, then lists no versions', () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined)

    fixture.detectChanges()

    expect(component.supportedAngularVersions).toEqual([])
  })

  it('given no shell federation instance, when initialized, then warns and lists no versions', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    provideFederationInstances([])

    fixture.detectChanges()

    expect(warn).toHaveBeenCalledWith(MISSING_SCOPE_MAP_WARNING)
    expect(component.supportedAngularVersions).toEqual([])
  })
})
