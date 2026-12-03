import { Harness, testId } from '@harnessed-ts/core'
import { ScribeHarness } from '../../scribe-harness'
import { SearchHitHarness } from './search-hit.harness'

/** `<s.Results>`: the list of hits. Its state is the state of the search. */
@Harness({ host: testId('scribe-search-results') })
export class SearchResultsHarness extends ScribeHarness {
  /** The hits on the page. */
  get hits(): SearchHitHarness {
    return this.childHarness(SearchHitHarness)
  }

  /** The text of each hit, in order. */
  async texts(): Promise<string[]> {
    return this.hits.map(hit => hit.text())
  }

  /** True while a new request runs and the list shows the last hits. */
  async isBusy(): Promise<boolean> {
    return (await this.self.attribute('aria-busy')) === 'true'
  }

  /** The number of hits on the page. */
  async hitCount(): Promise<number> {
    return this.hits.count()
  }
}
