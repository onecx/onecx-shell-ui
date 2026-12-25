import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed'
import { ComponentFixture, TestBed } from '@angular/core/testing'

import { createSlotGroup, fakeSlotGroupEnvironment, slotElements } from './slot-group-test-setup.harness'
import { SlotGroupComponent } from './slot-group.component'
import { SlotGroupHarness } from './slot-group.harness'

describe('SlotGroupComponent', () => {
  let fixture: ComponentFixture<SlotGroupComponent>
  let harness: SlotGroupHarness

  beforeEach(async () => {
    fakeSlotGroupEnvironment()
    jest.spyOn(console, 'log').mockImplementation(() => undefined)
    fixture = createSlotGroup()
    harness = await TestbedHarnessEnvironment.harnessForFixture(fixture, SlotGroupHarness)
  })

  afterEach(() => {
    TestBed.resetTestingModule()
    jest.restoreAllMocks()
  })

  it('given a name, when rendered, then the host exposes that name', async () => {
    expect(await harness.getName()).toBe('test-slot')
  })

  it('given a slot group, when rendered, then it has three slots', async () => {
    expect(await harness.getAllSlots()).toHaveLength(3)
  })

  it('given a new name, when rendered, then the slots are named by position', async () => {
    fixture.componentRef.setInput('name', 'new-slot')

    const slots = await harness.getAllSlots()

    const names = await Promise.all(slots.map((slot) => slot.getName()))
    expect(names).toEqual(['new-slot.start', 'new-slot.center', 'new-slot.end'])
  })

  it.each([
    ['start', () => harness.getStartSlot()],
    ['center', () => harness.getCenterSlot()],
    ['end', () => harness.getEndSlot()]
  ])('given a slot group, when the %s slot is looked up, then it is found', async (position, lookUp) => {
    const slot = await lookUp()

    expect(await slot?.getName()).toBe(`test-slot.${position}`)
  })

  it.each([
    ['start', () => harness.getStartSlot()],
    ['center', () => harness.getCenterSlot()],
    ['end', () => harness.getEndSlot()]
  ])('given unnamed slots, when the %s slot is looked up, then nothing is found', async (_position, lookUp) => {
    slotElements(fixture).forEach((slot) => slot.removeAttribute('name'))

    expect(await lookUp()).toBeNull()
  })

  it('given no name filter, when the harness predicate is evaluated, then it matches', async () => {
    expect(await SlotGroupHarness.with().evaluate(harness)).toBe(true)
  })

  it('given the name of the group, when the harness predicate is evaluated, then it matches', async () => {
    expect(await SlotGroupHarness.with({ name: 'test-slot' }).evaluate(harness)).toBe(true)
  })

  it('given another name, when the harness predicate is evaluated, then it does not match', async () => {
    expect(await SlotGroupHarness.with({ name: 'other' }).evaluate(harness)).toBe(false)
  })

  it('given only a reflected name, when the name is read, then returns the reflected name', async () => {
    const host: HTMLElement = fixture.nativeElement
    host.removeAttribute('name')
    host.setAttribute('ng-reflect-name', 'reflected-slot')

    expect(await harness.getName()).toBe('reflected-slot')
  })

  it('given no name attribute, when the name is read, then returns null', async () => {
    ;(fixture.nativeElement as HTMLElement).removeAttribute('name')

    expect(await harness.getName()).toBeNull()
  })

  it('given no class attribute, when the container classes are read, then returns none', async () => {
    ;(fixture.nativeElement as HTMLElement).removeAttribute('class')

    expect(await harness.getContainerGroupClasses()).toEqual([])
  })
})
