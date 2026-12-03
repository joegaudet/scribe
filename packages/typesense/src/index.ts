// The Typesense adapter (ADR 0001). It calls the REST API with `fetch`.
// Search parameters and response: https://typesense.org/docs/30.0/api/search.html
// Multi-search (each search goes through it): https://typesense.org/docs/30.0/api/federated-multi-search.html
// Vector and hybrid search: https://typesense.org/docs/30.0/api/vector-search.html
import {
  SearchError,
  type Doc,
  type Embed,
  type Feature,
  type Filter,
  type HighlightPart,
  type SearchProvider,
  type SearchQuery,
  type SearchRequest,
  type SearchResult,
} from '@scribe-ts/core'

export interface TypesenseOptions {
  /** The Typesense URL, or the URL of a proxy on the host (ADR 0002). */
  baseUrl: string
  /** A search key, or a function that gives a scoped key. A proxy needs no key. */
  apiKey?: string | (() => string | Promise<string>)
  /** The fields to search for each collection (`query_by`). `query.fields` replaces them. */
  queryBy?: Record<string, string[]>
  /** The `float[]` field with the vectors. The default is `embedding`. */
  vectorField?: string
  /** Gives the vector of a semantic query that has no `semantic.vector` (ADR 0004). */
  embed?: Embed
  /** The weight of the vector rank in a hybrid search, when the query gives no ratio. Default 0.3. */
  alpha?: number
  fetch?: typeof fetch
}

const NAME = 'typesense'
const PRE = ''
const POST = ''
const SUPPORTS: readonly Feature[] = [
  'text',
  'facets',
  'highlight',
  'typo',
  'sort',
  'filters',
  'vector',
  'hybrid',
]

const INVERSE = {
  eq: 'neq',
  neq: 'eq',
  in: 'nin',
  nin: 'in',
  lt: 'gte',
  gte: 'lt',
  gt: 'lte',
  lte: 'gt',
} as const

/** Moves a `not` down to the leaves, because `filter_by` cannot negate a group. */
function negate(filter: Filter): Filter {
  if ('and' in filter) return { or: filter.and.map(negate) }
  if ('or' in filter) return { and: filter.or.map(negate) }
  if ('not' in filter) return filter.not
  return { ...filter, op: INVERSE[filter.op] } as Filter
}

// Backticks keep commas, spaces and brackets in a string value.
const literal = (value: string | number | boolean) =>
  typeof value === 'string' ? `\`${value}\`` : String(value)

const OPS = {
  eq: ':=',
  neq: ':!=',
  in: ':=',
  nin: ':!=',
  lt: ':<',
  lte: ':<=',
  gt: ':>',
  gte: ':>=',
}

/** Translates a `Filter` to the `filter_by` syntax of Typesense. */
export function filterBy(filter: Filter): string {
  if ('and' in filter) return `(${filter.and.map(filterBy).join(' && ')})`
  if ('or' in filter) return `(${filter.or.map(filterBy).join(' || ')})`
  if ('not' in filter) return filterBy(negate(filter.not))
  const value = Array.isArray(filter.value)
    ? `[${filter.value.map(literal).join(',')}]`
    : literal(filter.value)
  return `${filter.field}${OPS[filter.op]}${value}`
}

/** Splits a value with highlight tags into parts. */
export function highlightParts(marked: string): HighlightPart[] {
  const parts: HighlightPart[] = []
  for (const [i, chunk] of marked.split(PRE).entries()) {
    const [inside, after] = i === 0 ? [undefined, chunk] : chunk.split(POST, 2)
    if (inside) parts.push({ text: inside, match: true })
    if (after) parts.push({ text: after, match: false })
  }
  return parts
}

interface TypesenseHit {
  document: Doc
  highlight?: Record<string, { value?: string; snippet?: string }>
  text_match?: number
  vector_distance?: number
}

interface TypesenseResult {
  code?: number
  error?: string
  found: number
  page: number
  hits: TypesenseHit[]
  facet_counts?: { field_name: string; counts: { value: string; count: number }[] }[]
  search_time_ms?: number
}

export function typesense(options: TypesenseOptions): SearchProvider {
  const send = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args))
  const vectorField = options.vectorField ?? 'embedding'
  const base = options.baseUrl.replace(/\/$/, '')

  async function params(index: string, query: SearchQuery) {
    const fields = query.fields ?? options.queryBy?.[index]
    const highlight = query.highlight === false ? [] : (query.highlight ?? fields ?? [])
    const perPage = query.perPage ?? 20
    let vector = query.semantic?.vector
    if (query.semantic && !vector) {
      if (!options.embed) throw SearchError.unsupported(NAME, 'vector')
      vector = await options.embed(query.q)
    }
    const hybrid = vector && query.q !== ''
    const alpha = query.semantic?.ratio ?? options.alpha ?? 0.3
    return {
      collection: index,
      q: query.q === '' ? '*' : query.q,
      ...(fields && !(vector && !hybrid) ? { query_by: fields.join(',') } : {}),
      ...(query.filter ? { filter_by: filterBy(query.filter) } : {}),
      ...(query.facets?.length ? { facet_by: query.facets.join(',') } : {}),
      ...(query.sort?.length
        ? { sort_by: query.sort.map(s => `${s.field}:${s.direction}`).join(',') }
        : {}),
      ...(query.typo === false ? { num_typos: 0 } : {}),
      ...(vector
        ? {
            vector_query: `${vectorField}:(${JSON.stringify(vector)}${hybrid ? `, alpha:${alpha}` : ''})`,
          }
        : {}),
      highlight_fields: highlight.length ? highlight.join(',') : 'none',
      highlight_full_fields: highlight.join(','),
      highlight_start_tag: PRE,
      highlight_end_tag: POST,
      exclude_fields: vectorField,
      page: query.page ?? 1,
      per_page: perPage,
    }
  }

  async function multi(requests: SearchRequest[]): Promise<SearchResult[]> {
    const searches = await Promise.all(requests.map(r => params(r.index, r.query)))
    const key = typeof options.apiKey === 'function' ? await options.apiKey() : options.apiKey
    const signal = requests.find(r => r.query.signal)?.query.signal
    let response: Response
    try {
      response = await send(`${base}/multi_search`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(key ? { 'X-TYPESENSE-API-KEY': key } : {}),
        },
        body: JSON.stringify({ searches }),
        ...(signal ? { signal } : {}),
      })
    } catch (cause) {
      if (signal?.aborted) throw cause
      throw new SearchError('network', 'typesense: the request failed.', { provider: NAME, cause })
    }
    const body = (await response.json().catch(() => undefined)) as
      { message?: string; results?: TypesenseResult[] } | undefined
    if (!response.ok || !body?.results)
      throw new SearchError(
        SearchError.kindOf(response.status),
        `typesense: ${body?.message ?? `HTTP ${response.status}`}`,
        { provider: NAME, status: response.status, raw: body },
      )
    return body.results.map((raw, i) => {
      if (raw.code && raw.code >= 300)
        throw new SearchError(SearchError.kindOf(raw.code), `typesense: ${raw.error}`, {
          provider: NAME,
          status: raw.code,
          raw,
        })
      const search = searches[i]
      return {
        hits: raw.hits.map(hit => ({
          id: hit.document.id,
          document: hit.document,
          score: hit.vector_distance ?? hit.text_match ?? null,
          highlights: Object.fromEntries(
            Object.entries(hit.highlight ?? {}).flatMap(([field, h]) => {
              const value = h.value ?? h.snippet
              return typeof value === 'string' ? [[field, highlightParts(value)]] : []
            }),
          ),
          raw: hit,
        })),
        total: raw.found,
        totalExact: true,
        page: raw.page,
        perPage: search?.per_page ?? 20,
        facets: Object.fromEntries(
          (raw.facet_counts ?? []).map(f => [
            f.field_name,
            f.counts.map(c => ({ value: c.value, count: c.count })),
          ]),
        ),
        tookMs: raw.search_time_ms ?? null,
        raw,
      }
    })
  }

  return {
    name: NAME,
    supports: SUPPORTS,
    async search<T extends Doc = Doc>(index: string, query: SearchQuery) {
      const [result] = await multi([{ index, query }])
      return result as SearchResult<T>
    },
    multiSearch: multi,
  }
}
