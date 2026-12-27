import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed'
import { ComponentFixture, TestBed } from '@angular/core/testing'

import { createSlotGroup, fakeSlotGroupEnvironment } from './slot-group-test-setup.harness'
import { SlotGroupComponent } from './slot-group.component'
import { SlotGroupHarness } from './slot-group.harness'

describe('SlotGroupComponent', () => {
  let fixture: ComponentFixture<SlotGroupComponent>
  let harness: SlotGroupHarness

  async function slotNames() {
    const slots = await harness.getAllSlots()
    return Promise.all(slots.map((slot) => slot.getName()))
  }

  beforeEach(async () => {
    fakeSlotGroupEnvironment()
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

  it('given a name, when rendered, then it has a start, center and end slot named after the group', async () => {
    expect(await slotNames()).toEqual(['test-slot.start', 'test-slot.center', 'test-slot.end'])
  })

  it('given a rendered group, when its name changes, then the host exposes the new name', async () => {
    fixture.componentRef.setInput('name', 'new-slot')

    expect(await harness.getName()).toBe('new-slot')
  })

  it('given a rendered group, when its name changes, then the slots are renamed', async () => {
    fixture.componentRef.setInput('name', 'new-slot')

    expect(await slotNames()).toEqual(['new-slot.start', 'new-slot.center', 'new-slot.end'])
  })
})
