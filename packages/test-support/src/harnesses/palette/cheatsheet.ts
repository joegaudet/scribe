import { Harness, testId } from '@harnessed-ts/core'
import { ScribeHarness } from '../../scribe-harness'

/** The cheatsheet: the keys of the commands of the current page. */
@Harness({ host: testId('scribe-cheatsheet') })
export class CheatsheetHarness extends ScribeHarness {
  /** The section titles, in order. */
  async sections(): Promise<string[]> {
    const titles = this.elementBy(testId('scribe-cheatsheet-section'))
    if ((await titles.count()) === 0) return []
    return (await titles.texts()).map(text => text.trim())
  }

  /** Each shortcut as `title: keys`, for example `Toggle the theme: Ctrl J`. */
  async shortcuts(): Promise<string[]> {
    const rows = this.elementBy(testId('scribe-shortcut'))
    if ((await rows.count()) === 0) return []
    return rows.map(async row => {
      const title = (await row.attribute('data-title')) ?? ''
      const keys = (await row.attribute('data-keys')) ?? ''
      return `${title}: ${keys}`
    })
  }
}
