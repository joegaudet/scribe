import Component from '@glimmer/component'
import { hash } from '@ember/helper'
import type { WithBoundArgs } from '@glint/template'
import type {
  Doc,
  Filter,
  IndexSchema,
  SearchProvider,
  SearchResult,
  SortField,
} from '@scribe-ts/core'
import { searchResource } from '../search-resource.ts'
import type { Refinements, SearchOptions, SearchParams, SearchState } from '../search-state.ts'
import SearchEmpty from './search-empty.gts'
import SearchError from './search-error.gts'
import SearchFacets from './search-facets.gts'
import SearchHighlight from './search-highlight.gts'
import SearchHit from './search-hit.gts'
import SearchInput from './search-input.gts'
import SearchPagination from './search-pagination.gts'
import SearchResults from './search-results.gts'

export interface SearchSignature<T extends Doc, F extends keyof T & string> {
  Args: {
    provider: SearchProvider
    /** The schema from `defineIndex<Doc>()`. It gives the hit type and the facet names. */
    index: IndexSchema<T, F>
    debounce?: number
    perPage?: number
    facets?: readonly F[]
    filter?: Filter
    sort?: SortField[]
    query?: SearchOptions<T, F>['query']
    /** The first query, page and refinements, for example from `searchQueryParams()`. */
    q?: string
    page?: number
    refinements?: Refinements<F>
    onChange?: (params: SearchParams<F>) => void
    onResult?: (result: SearchResult<T>) => void
  }
  Blocks: {
    default: [
      {
        state: SearchState<T, F>
        Input: WithBoundArgs<typeof SearchInput, 'state'>
        Results: WithBoundArgs<typeof SearchResults<T>, 'state'>
        Hit: typeof SearchHit
        Highlight: typeof SearchHighlight<T>
        Facets: WithBoundArgs<typeof SearchFacets<F>, 'state'>
        Pagination: WithBoundArgs<typeof SearchPagination, 'state'>
        Empty: WithBoundArgs<typeof SearchEmpty, 'state'>
        Error: WithBoundArgs<typeof SearchError, 'state'>
      },
    ]
  }
  Element: HTMLDivElement
}

/**
 * A search box and its results (ADR 0006). It yields its parts, each bound to one search state:
 *
 *   <Search @provider={{scribe.books}} @index={{books}} as |s|>
 *     <s.Input />
 *     <s.Facets @field="genre" />
 *     <s.Results as |hit|><s.Hit><s.Highlight @hit={{hit}} @field="title" /></s.Hit></s.Results>
 *     <s.Empty /> <s.Error /> <s.Pagination />
 *   </Search>
 *
 * It reads its arguments once. To change the provider, the index or the filter, render a new
 * `<Search>` (for example in an `{{#each}}` with a key).
 */
export default class Search<T extends Doc, F extends keyof T & string = never> extends Component<
  SearchSignature<T, F>
> {
  state: SearchState<T, F> = searchResource<T, F>(this, { ...this.args })

  <template>
    <div data-test-scribe-search data-state={{this.state.status}} ...attributes>
      {{yield
        (hash
          state=this.state
          Input=(component SearchInput state=this.state)
          Results=(component SearchResults state=this.state)
          Hit=SearchHit
          Highlight=SearchHighlight
          Facets=(component SearchFacets state=this.state)
          Pagination=(component SearchPagination state=this.state)
          Empty=(component SearchEmpty state=this.state)
          Error=(component SearchError state=this.state)
        )
      }}
    </div>
  </template>
}
