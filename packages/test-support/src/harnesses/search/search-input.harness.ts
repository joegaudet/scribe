import { Harness, testId } from '@harnessed-ts/core'
import { ScribeHarness } from '../../scribe-harness'

/** `<s.Input>`: the search box. Its state is the state of the search. */
@Harness({ host: testId('scribe-search-input') })
export class SearchInputHarness extends ScribeHarness {
  /** Types the text, as a person does. The search runs after the debounce. */
  async type(text: string): Promise<void> {
    await this.self.fill(text)
  }

  /** The text in the box. */
  async value(): Promise<string> {
    return this.self.inputValue()
  }

  /** The accessible name of the box. */
  async label(): Promise<string | null> {
    return this.self.attribute('aria-label')
  }
}
