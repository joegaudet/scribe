import { Harness, role, testId } from '@harnessed-ts/core'
import { ScribeHarness } from '../../scribe-harness'

/** One item of the palette list: a command, a search hit or a step option. */
@Harness({ host: role('option') })
export class MenuItemHarness extends ScribeHarness {
  /** The text of the item, without its kind and its keys. */
  async label(): Promise<string> {
    return (await this.elementBy(testId('scribe-item-label')).text()).trim()
  }

  /** The key labels of the first binding, for example `['⌘', 'K']`, or an empty list. */
  async keys(): Promise<string[]> {
    const keys = this.elementBy(testId('scribe-item-key'))
    if ((await keys.count()) === 0) return []
    return (await keys.texts()).map(text => text.trim())
  }

  /** The kind label, for example "Note", or null. */
  async kind(): Promise<string | null> {
    const kind = this.elementBy(testId('scribe-item-kind'))
    return (await kind.count()) > 0 ? (await kind.text()).trim() : null
  }

  /** True when the arrow keys selected this item. */
  async isActive(): Promise<boolean> {
    return (await this.self.attribute('aria-selected')) === 'true'
  }

  async choose(): Promise<void> {
    await this.self.click()
  }
}
