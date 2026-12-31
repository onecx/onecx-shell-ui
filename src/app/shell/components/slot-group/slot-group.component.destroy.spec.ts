import { TestBed } from '@angular/core/testing'

import { ResizedEventsTopic, ResizedEventType, TopicResizedEventType } from '@onecx/integration-interface'

import { createSlotGroup, fakeSlotGroupEnvironment, ResizeObserverMock } from './slot-group-test-setup.harness'

describe('SlotGroupComponent destroy', () => {
  let published: TopicResizedEventType[]

  beforeEach(() => {
    vi.useFakeTimers()
    const topic = fakeSlotGroupEnvironment()
    published = []
    topic.subscribe((event) => published.push(event))
  })

  afterEach(() => {
    TestBed.resetTestingModule()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('given a pending size change, when destroyed before the debounce elapses, then nothing is published', () => {
    const fixture = createSlotGroup()
    vi.advanceTimersByTime(1000)
    published.length = 0
    ResizeObserverMock.observing(fixture.nativeElement)?.resize(200, 100)

    fixture.destroy()
    vi.advanceTimersByTime(1000)

    expect(published.filter((event) => event.type === ResizedEventType.SLOT_GROUP_RESIZED)).toEqual([])
  })

  it('given a slot group, when destroyed, then the event topic it listens on is closed', () => {
    const close = vi.spyOn(ResizedEventsTopic.prototype, 'destroy')
    const fixture = createSlotGroup()

    // The child slots close topics of their own: the first listener is the slot group itself
    const [ownTopic] = vi.mocked(ResizedEventsTopic.prototype.pipe).mock.contexts

    fixture.destroy()

    expect(close.mock.contexts).toContain(ownTopic)
  })
})
