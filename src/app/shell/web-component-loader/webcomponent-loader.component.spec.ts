import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { of } from 'rxjs'

import { AppStateService } from '@onecx/angular-integration-interface'
import { dataMfeElementKey } from '@onecx/angular-utils'

import { dataStyleIdKey, dataStyleIsolationKey } from 'src/scope-polyfill/utils'
import { WebcomponentLoaderComponent } from './webcomponent-loader.component'
import { WebcomponentLoaderModule } from './webcomponent-loader.module'

const remoteMfe = { appId: 'app', productName: 'product', elementName: 'remote-tag' }

const appStateWith = (currentMfe: Partial<typeof remoteMfe>) => ({
  provide: AppStateService,
  useValue: { currentMfe$: { asObservable: () => of(currentMfe) } }
})

const createLoader = (currentMfe: Partial<typeof remoteMfe>) => {
  TestBed.configureTestingModule({
    declarations: [WebcomponentLoaderComponent],
    providers: [appStateWith(currentMfe)]
  })
  return TestBed.createComponent(WebcomponentLoaderComponent)
}

/** The loader adds the element once the current MFE has arrived, which is asynchronous. */
const elementAdded = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('WebcomponentLoaderComponent', () => {
  it('given a current MFE, when rendered, then its element is added with style isolation data', async () => {
    const fixture = createLoader(remoteMfe)

    fixture.detectChanges()
    await elementAdded()

    const root: HTMLElement = fixture.nativeElement
    const element = root.querySelector<HTMLElement>('.webcomponentwrapper > remote-tag')
    expect(element?.dataset[dataStyleIdKey]).toBe('product|app')
    expect(element?.dataset[dataStyleIsolationKey]).toBe('')
    expect(element?.dataset[dataMfeElementKey]).toBe('')
  })

  it('given a current MFE without element name, when initialized, then it is rejected', async () => {
    const fixture = createLoader({ appId: 'app', productName: 'product' })

    const initialization = fixture.componentInstance.ngAfterContentInit()

    await expect(initialization).rejects.toThrow('elementName is missing in the configuration')
    expect((fixture.nativeElement as HTMLElement).querySelector('.webcomponentwrapper')?.childElementCount).toBe(0)
  })
})

describe('WebcomponentLoaderModule', () => {
  it('given the loader module, when any path is opened, then the element of the current MFE is shown', async () => {
    TestBed.configureTestingModule({
      imports: [WebcomponentLoaderModule],
      providers: [provideRouter([]), appStateWith(remoteMfe)]
    })
    const harness = await RouterTestingHarness.create()

    await harness.navigateByUrl('/some/nested/page')
    await elementAdded()

    expect(harness.routeNativeElement?.querySelector('remote-tag')).toBeTruthy()
  })
})
