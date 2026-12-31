import { ComponentFixture, TestBed } from '@angular/core/testing'

import { FakeTopic } from '@onecx/accelerator'
import { ResizedEventType, TopicResizedEventType } from '@onecx/integration-interface'

import { createSlotGroup, fakeSlotGroupEnvironment, ResizeObserverMock } from './slot-group-test-setup.harness'
import { SlotGroupComponent } from './slot-group.component'

const settleTimeMs = 1000

function groupResized(width: number, height: number): TopicResizedEventType {
  return {
    type: ResizedEventType.SLOT_GROUP_RESIZED,
    payload: { slotGroupName: 'test-slot', slotGroupDetails: { width, height } }
  }
}

function request(
  type: ResizedEventType.SLOT_GROUP_RESIZED | ResizedEventType.SLOT_RESIZED,
  name: string
): TopicResizedEventType {
  return { type: ResizedEventType.REQUESTED_EVENTS_CHANGED, payload: { type, name } }
}

describe('SlotGroupComponent resizing', () => {
  let fixture: ComponentFixture<SlotGroupComponent>
  let topic: FakeTopic<TopicResizedEventType>
  let observer: ResizeObserverMock
  let published: TopicResizedEventType[]

  /** Lets pending size changes settle and forgets everything published until then. */
  function recordFromSettledState() {
    vi.advanceTimersByTime(settleTimeMs)
    published.length = 0
  }

  function groupEvents() {
    return published.filter((event) => event.type === ResizedEventType.SLOT_GROUP_RESIZED)
  }

  beforeEach(() => {
    vi.useFakeTimers()
    topic = fakeSlotGroupEnvironment()
    published = []
    topic.subscribe((event) => published.push(event))
    fixture = createSlotGroup()
    observer = ResizeObserverMock.observing(fixture.nativeElement) as ResizeObserverMock
  })

  afterEach(() => {
    TestBed.resetTestingModule()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('given a slot group, when initialized, then its host element is observed', () => {
    expect(observer.observed).toEqual([fixture.nativeElement])
  })

  it('given a notification without entries, when received, then nothing is published', () => {
    recordFromSettledState()

    observer.notifyWithoutEntries()
    vi.advanceTimersByTime(settleTimeMs)

    expect(published).toEqual([])
  })

  it('given rapid size changes, when they settle, then only the latest size is published', () => {
    recordFromSettledState()

    observer.resize(100, 50)
    observer.resize(120, 60)
    observer.resize(140, 70)
    vi.advanceTimersByTime(settleTimeMs)

    expect(groupEvents()).toEqual([groupResized(140, 70)])
  })

  it('given a known size, when events for this group are requested, then the size is published', () => {
    observer.resize(200, 100)
    recordFromSettledState()

    topic.publish(request(ResizedEventType.SLOT_GROUP_RESIZED, 'test-slot'))

    expect(groupEvents()).toEqual([groupResized(200, 100)])
  })

  it.each([
    ['slot events', request(ResizedEventType.SLOT_RESIZED, 'test-slot')],
    ['another slot group', request(ResizedEventType.SLOT_GROUP_RESIZED, 'other-slot')]
  ])('given a request for %s, when received, then no size is published', (_target, event) => {
    recordFromSettledState()

    topic.publish(event)

    expect(groupEvents()).toEqual([])
  })

  it('given a published size, when it is received back, then it is not published again', () => {
    recordFromSettledState()

    topic.publish(groupResized(200, 100))

    expect(published).toEqual([groupResized(200, 100)])
  })

  it('given a slot group, when destroyed, then the resize observer is disconnected', () => {
    fixture.destroy()

    expect(observer.disconnect).toHaveBeenCalled()
  })

  it('given a destroyed slot group, when its events are requested, then nothing is published', () => {
    recordFromSettledState()
    fixture.destroy()
    published.length = 0

    topic.publish(request(ResizedEventType.SLOT_GROUP_RESIZED, 'test-slot'))

    expect(groupEvents()).toEqual([])
  })

  it('given a slot group without a measured size, when it settles, then an unknown size is published', () => {
    vi.advanceTimersByTime(settleTimeMs)

    expect(groupEvents()).toEqual([groupResized(-1, -1)])
  })

  it('given a pending size change, when the slot group is destroyed, then the size is published once and not again later', () => {
    recordFromSettledState()
    observer.resize(100, 50)

    fixture.destroy()
    const publishedOnDestroy = groupEvents()
    vi.advanceTimersByTime(settleTimeMs)

    expect(publishedOnDestroy).toEqual([groupResized(100, 50)])
    expect(groupEvents()).toEqual(publishedOnDestroy)
  })

  it('given a slot group that was never initialized, when it is destroyed, then nothing fails', () => {
    const uninitialized = TestBed.createComponent(SlotGroupComponent)

    expect(() => uninitialized.destroy()).not.toThrow()
  })
})
