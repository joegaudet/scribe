import { Harness, testId } from '@harnessed-ts/core'
import { ScribeHarness } from '../../scribe-harness'
import { SearchEmptyHarness } from './search-empty.harness'
import { SearchErrorHarness } from './search-error.harness'
import { SearchFacetsHarness } from './search-facets.harness'
import { SearchInputHarness } from './search-input.harness'
import { SearchPaginationHarness } from './search-pagination.harness'
import { SearchResultsHarness } from './search-results.harness'

/**
 * `<Search>`: the box and all its parts. Its state is `loading`, `ready` or `error`.
 *
 *   const search = new SearchHarness(ember())
 *   await search.input.type('dune')
 *   await search.results.hitCount.should.equal(1)
 */
@Harness({ host: testId('scribe-search') })
export class SearchHarness extends ScribeHarness {
  get input(): SearchInputHarness {
    return this.childHarness(SearchInputHarness)
  }

  get results(): SearchResultsHarness {
    return this.childHarness(SearchResultsHarness)
  }

  /** The facet list with this legend (the `@label`, or else the field name). */
  facets(legend: string | RegExp): SearchFacetsHarness {
    return SearchFacetsHarness.named(this._env, legend, this._scope)
  }

  get pagination(): SearchPaginationHarness {
    return this.childHarness(SearchPaginationHarness)
  }

  get empty(): SearchEmptyHarness {
    return this.childHarness(SearchEmptyHarness)
  }

  get error(): SearchErrorHarness {
    return this.childHarness(SearchErrorHarness)
  }
}
