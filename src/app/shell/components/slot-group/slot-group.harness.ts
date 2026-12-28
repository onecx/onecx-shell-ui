import { ContentContainerComponentHarness } from '@angular/cdk/testing'
import { SlotHarness } from '@onecx/angular-remote-components/testing'

/**
 * Harness for interacting with an OCX slot group component in tests.
 *
 * Provides methods to inspect the container and individual slots (start, center, end)
 * within a slot group, including their styles, classes, and content.
 */
export class SlotGroupHarness extends ContentContainerComponentHarness {
  static readonly hostSelector = 'ocx-slot-group'

  /**
   * Gets the name of the slot group from the 'name' attribute.
   * @returns Promise that resolves to the name or null if not found.
   */
  async getName(): Promise<string | null> {
    const host = await this.host()
    return await host.getAttribute('name')
  }

  /**
   * Gets specific CSS property values from the slot group's host element.
   * @param properties Array of CSS property names to retrieve.
   * @returns Promise that resolves to an object mapping property names to their CSS values.
   */
  async getContainerStyles(properties: string[]): Promise<Record<string, string>> {
    const host = await this.host()

    const values = await Promise.all(
      properties.map(async (property) => ({
        property,
        value: await host.getCssValue(property)
      }))
    )

    return values.reduce<Record<string, string>>((result, { property, value }) => {
      result[property] = value
      return result
    }, {})
  }

  /**
   * Gets the CSS classes from the slot group's host element.
   * @returns Promise that resolves to an array of CSS class names.
   */
  async getContainerGroupClasses(): Promise<string[]> {
    const host = await this.host()
    const className = await host.getProperty<string>('className')
    return className.split(' ')
  }

  /**
   * Gets all slot harnesses within the slot group.
   * @returns Promise that resolves to an array of all slot harnesses.
   */
  async getAllSlots(): Promise<SlotHarness[]> {
    return await this.locatorForAll(SlotHarness)()
  }
}
