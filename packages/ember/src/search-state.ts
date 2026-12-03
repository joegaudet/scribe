import { tracked } from '@glimmer/tracking'
import { associateDestroyableChild, isDestroying, registerDestructor } from '@ember/destroyable'
import {
  SearchError,
  type Doc,
  type FacetValue,
  type Filter,
  type Hit,
  type IndexSchema,
  type SearchProvider,
  type SearchQuery,
  type SearchResult,
  type SortField,
} from '@scribe-ts/core'

/** The selected values of each facet. */
export type Refinements<F extends string = string> = Partial<Record<F, string[]>>

/** The part of the state that a URL keeps (`searchQueryParams()`). */
export interface SearchParams<F extends string = string> {
  q: string
  page: number
  refinements: Refinements<F>
}

export interface SearchOptions<T extends Doc = Doc, F extends keyof T & string = keyof T & string> {
  provider: SearchProvider
  /** The schema from `defineIndex()`. Its name is the index, and its facets are counted. */
  index: IndexSchema<T, F>
  /** Milliseconds between the last typed key and the request. The default is 200. */
  debounce?: number
  /** Hits on one page. The default is 20. */
  perPage?: number
  /** The facets to count. The default is the facets of the schema. */
  facets?: readonly F[]
  /** A filter of the host. The facet refinements are added to it. */
  filter?: Filter
  sort?: SortField[]
  /** More query options, for example `highlight` or `typo`. */
  query?: Partial<Omit<SearchQuery, 'q' | 'page' | 'perPage' | 'filter' | 'facets' | 'signal'>>
  /** The first query, page and refinements, for example from the URL. */
  q?: string
  page?: number
  refinements?: Refinements<F>
  /** Called after each change of the query, page or refinements. */
  onChange?: (params: SearchParams<F>) => void
  /** Called with each result, for example `pushHits(store, 'book')`. */
  onResult?: (result: SearchResult<T>) => void
  /** Called when work starts and ends, so tests can wait for it. `searchResource` sets them. */
  hooks?: { begin(): unknown; end(token: unknown): void }
}

export type SearchStatus = 'loading' | 'ready' | 'error'

/**
 * The state of one search box: the query, the page, the facet refinements and the last result.
 * It debounces typed text, aborts the old request when a new one starts, and keeps the last
 * result while the new request runs. It stops when its parent is destroyed.
 */
export class SearchState<T extends Doc = Doc, F extends keyof T & string = keyof T & string> {
  @tracked q: string
  @tracked page: number
  @tracked refinements: Refinements<F>
  @tracked result: SearchResult<T> | null = null
  @tracked error: SearchError | null = null
  @tracked isLoading = false

  private controller: AbortController | null = null
  private timer: { id: ReturnType<typeof setTimeout>; token: unknown } | null = null

  readonly options: SearchOptions<T, F>

  constructor(parent: object, options: SearchOptions<T, F>) {
    this.options = options
    this.q = options.q ?? ''
    this.page = options.page ?? 1
    this.refinements = options.refinements ?? {}
    associateDestroyableChild(parent, this)
    registerDestructor(this, () => this.cancel())
    this.run()
  }

  get status(): SearchStatus {
    if (this.isLoading) return 'loading'
    return this.error ? 'error' : 'ready'
  }

  get hits(): Hit<T>[] {
    return this.result?.hits ?? []
  }

  get total(): number {
    return this.result?.total ?? 0
  }

  get perPage(): number {
    return this.options.perPage ?? 20
  }

  get pageCount(): number {
    return Math.ceil(this.total / this.perPage)
  }

  get facets(): Partial<Record<F, FacetValue[]>> {
    return (this.result?.facets ?? {}) as Partial<Record<F, FacetValue[]>>
  }

  /** True when the last search is done and found nothing. */
  get isEmpty(): boolean {
    return this.status === 'ready' && this.result !== null && this.total === 0
  }

  /** Sets the typed text. The search runs after the debounce, from page 1. */
  setQuery = (q: string): void => {
    this.q = q
    this.page = 1
    this.changed()
    this.clearTimer()
    const token = this.options.hooks?.begin()
    this.timer = {
      token,
      id: setTimeout(() => {
        this.timer = null
        this.run(token)
      }, this.options.debounce ?? 200),
    }
  }

  setPage = (page: number): void => {
    this.page = Math.max(1, page)
    this.changed()
    this.run()
  }

  /** Adds the value to the refinements of the facet, or removes it. */
  toggle = (field: F, value: string): void => {
    const values = this.refinements[field] ?? []
    const next = values.includes(value) ? values.filter(v => v !== value) : [...values, value]
    this.refinements = { ...this.refinements, [field]: next }
    this.page = 1
    this.changed()
    this.run()
  }

  isRefined = (field: F, value: string): boolean => {
    return this.refinements[field]?.includes(value) ?? false
  }

  /** Runs the search again now, for example after an error. */
  retry = (): void => {
    this.run()
  }

  /** The query that the state sends now. */
  get query(): SearchQuery {
    const { options } = this
    const refined: Filter[] = Object.entries(this.refinements as Record<string, string[]>)
      .filter(([, values]) => values.length > 0)
      .map(([field, value]) => ({ field, op: 'in', value }))
    const filters = [...(options.filter ? [options.filter] : []), ...refined]
    return {
      ...options.query,
      q: this.q,
      page: this.page,
      perPage: this.perPage,
      facets: [...(options.facets ?? options.index.facets)],
      ...(options.sort ? { sort: options.sort } : {}),
      ...(filters.length === 0
        ? {}
        : { filter: filters.length === 1 ? filters[0] : { and: filters } }),
    }
  }

  /** Stops the debounce and the request. The destructor of the state calls it. */
  cancel(): void {
    this.clearTimer()
    this.controller?.abort()
  }

  /** Tells the host of a change by the user. The first search is not a change. */
  private changed(): void {
    this.options.onChange?.({ q: this.q, page: this.page, refinements: this.refinements })
  }

  private clearTimer(): void {
    if (!this.timer) return
    clearTimeout(this.timer.id)
    this.options.hooks?.end(this.timer.token)
    this.timer = null
  }

  private run(token: unknown = this.options.hooks?.begin()): void {
    this.clearTimer()
    this.controller?.abort()
    const controller = new AbortController()
    this.controller = controller
    this.isLoading = true
    this.options.provider
      .search<T>(this.options.index.name, { ...this.query, signal: controller.signal })
      .then(
        result => {
          if (controller.signal.aborted) return
          this.result = result
          this.error = null
          this.options.onResult?.(result)
        },
        (caught: unknown) => {
          if (controller.signal.aborted) return
          this.error =
            caught instanceof SearchError
              ? caught
              : new SearchError(
                  'network',
                  caught instanceof Error ? caught.message : String(caught),
                  {
                    provider: this.options.provider.name,
                    cause: caught,
                  },
                )
        },
      )
      .finally(() => {
        if (this.controller === controller && !isDestroying(this)) this.isLoading = false
        this.options.hooks?.end(token)
      })
  }
}
