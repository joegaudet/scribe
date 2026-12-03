import { Harness, testId } from '@harnessed-ts/core'
import { ScribeHarness } from '../../scribe-harness'
import { SearchHighlightHarness } from './search-highlight.harness'

/** `<s.Hit>`: one hit of the results. */
@Harness({ host: testId('scribe-search-hit') })
export class SearchHitHarness extends ScribeHarness {
  /** The highlights in this hit. */
  get highlights(): SearchHighlightHarness {
    return this.childHarness(SearchHighlightHarness)
  }

  /** The matched words of all highlights in this hit, in order. */
  async matches(): Promise<string[]> {
    return (await this.highlights.map(h => h.matches())).flat()
  }
}
