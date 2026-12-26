import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'

import { FakeTopic } from '@onecx/accelerator'
import { SlotComponent, SlotService } from '@onecx/angular-remote-components'
import { SlotServiceMock } from '@onecx/angular-remote-components/mocks'
import { ResizedEventsTopic, TopicResizedEventType } from '@onecx/integration-interface'

import { SlotGroupComponent } from './slot-group.component'

export class ResizeObserverMock {
  static readonly instances: ResizeObserverMock[] = []
  readonly observed: Element[] = []
  readonly disconnect = jest.fn()
  readonly unobserve = jest.fn()

  constructor(private readonly callback: ResizeObserverCallback) {
    ResizeObserverMock.instances.push(this)
  }

  static observing(element: Element): ResizeObserverMock | undefined {
    return ResizeObserverMock.instances.find((instance) => instance.observed.includes(element))
  }

  observe(element: Element) {
    this.observed.push(element)
  }

  resize(width: number, height: number) {
    const entry = { contentRect: { width, height } } as ResizeObserverEntry
    this.callback([entry], this as unknown as ResizeObserver)
  }

  notifyWithoutEntries() {
    this.callback([], this as unknown as ResizeObserver)
  }
}

/** Replaces the browser and messaging collaborators of the slot group with in-memory fakes. */
export function fakeSlotGroupEnvironment(): FakeTopic<TopicResizedEventType> {
  const topic = new FakeTopic<TopicResizedEventType>()
  ResizeObserverMock.instances.length = 0
  globalThis.ResizeObserver = ResizeObserverMock
  jest
    .spyOn(ResizedEventsTopic.prototype, 'pipe')
    .mockImplementation(((...operations: Parameters<typeof topic.pipe>) =>
      topic.pipe(...operations)) as ResizedEventsTopic['pipe'])
  jest.spyOn(ResizedEventsTopic.prototype, 'publish').mockImplementation((event) => topic.publish(event))
  return topic
}

export function createSlotGroup(name = 'test-slot'): ComponentFixture<SlotGroupComponent> {
  TestBed.configureTestingModule({
    imports: [SlotGroupComponent],
    providers: [provideHttpClient(), provideHttpClientTesting(), { provide: SlotService, useClass: SlotServiceMock }]
  })
  const fixture = TestBed.createComponent(SlotGroupComponent)
  fixture.componentRef.setInput('name', name)
  fixture.detectChanges()
  return fixture
}

export function childSlots(fixture: ComponentFixture<SlotGroupComponent>): SlotComponent[] {
  return fixture.debugElement.queryAll(By.directive(SlotComponent)).map((slot) => slot.componentInstance)
}

export function slotElements(fixture: ComponentFixture<SlotGroupComponent>): HTMLElement[] {
  return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('ocx-slot'))
}

export function sortedClasses(classes: Iterable<string>): string[] {
  return Array.from(classes).sort((a, b) => a.localeCompare(b))
}
