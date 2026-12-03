import { Harness, role, testId } from '@harnessed-ts/core'
import { ScribeHarness } from '../../scribe-harness'

/** The history panel: the undo stack, newest first, and the undo refusal. */
@Harness({ host: testId('scribe-history') })
export class HistoryPanelHarness extends ScribeHarness {
  /** Each entry as its title, with ` (undone)` after an undone entry. */
  async entries(): Promise<string[]> {
    const rows = this.elementBy(testId('scribe-history-entry'))
    if ((await rows.count()) === 0) return []
    return rows.map(async row => {
      const title = (await row.attribute('data-title')) ?? ''
      return (await row.attribute('data-undone')) === 'true' ? `${title} (undone)` : title
    })
  }

  async undo(): Promise<void> {
    await this.elementBy(role('button', { name: 'Undo' })).click()
  }

  async redo(): Promise<void> {
    await this.elementBy(role('button', { name: 'Redo' })).click()
  }

  /** True when the Undo button is there and enabled. */
  async canUndo(): Promise<boolean> {
    const button = this.elementBy(role('button', { name: 'Undo' }))
    return (await button.count()) > 0 && (await button.isEnabled())
  }

  /** The text of the refusal, or null. */
  async refusal(): Promise<string | null> {
    const alert = this.elementBy(role('alert'))
    return (await alert.count()) > 0 ? (await alert.text()).replace(/\s+/g, ' ').trim() : null
  }

  async dismiss(): Promise<void> {
    await this.elementBy(role('button', { name: 'Dismiss' })).click()
  }
}
