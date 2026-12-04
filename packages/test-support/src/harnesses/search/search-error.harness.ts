import { Harness, role, testId } from '@harnessed-ts/core'
import { ScribeHarness } from '../../scribe-harness'

/** `<s.Error>`: it shows when the last search failed. */
@Harness({ host: testId('scribe-search-error') })
export class SearchErrorHarness extends ScribeHarness {
  /** The kind of the error, for example `auth`. */
  async kind(): Promise<string | null> {
    return this.self.attribute('data-test-scribe-search-error')
  }

  /** Runs the search again. */
  async retry(): Promise<void> {
    await this.elementBy(role('button', { name: /try again/i })).click()
  }
}
