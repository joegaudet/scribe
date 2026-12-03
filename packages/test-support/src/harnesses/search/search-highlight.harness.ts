import { Harness, testId } from '@harnessed-ts/core'
import { ScribeHarness } from '../../scribe-harness'

/** `<s.Highlight>`: the text of one field of a hit, with each matched word marked. */
@Harness({ host: testId('scribe-search-highlight') })
export class SearchHighlightHarness extends ScribeHarness {
  /** The text of each matched part, in order. */
  async matches(): Promise<string[]> {
    const marks = this.elementBy(testId('scribe-search-mark'))
    return (await marks.count()) === 0 ? [] : marks.texts()
  }

  /** The field that it shows. */
  async field(): Promise<string | null> {
    return this.self.attribute('data-field')
  }
}
