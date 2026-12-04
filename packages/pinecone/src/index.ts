// The Pinecone adapter (ADR 0001, ADR 0004). It calls the data plane REST API with `fetch`.
// Pinecone has no safe browser key, so the adapter sends no key: use a proxy (ADR 0002).
// Query: https://docs.pinecone.io/reference/api/latest/data-plane/query
// Metadata filters: https://docs.pinecone.io/guides/search/filter-by-metadata
// API versions: https://docs.pinecone.io/reference/api/versioning
import {
  SearchError,
  type Doc,
  type Embed,
  type Feature,
  type Filter,
  type SearchProvider,
  type SearchQuery,
  type SearchRequest,
  type SearchResult,
} from '@scribe-ts/core'

export interface PineconeOptions {
  /**
   * The URL of a proxy on the host. The adapter sends `POST {baseUrl}/{index}/query`. The proxy
   * adds the key, and sends the body to the host of that index.
   */
  baseUrl: string
  /** Gives the vector of the typed words (ADR 0004). Without it, a query needs `semantic.vector`. */
  embed?: Embed
  /** The `X-Pinecone-Api-Version` header. The default is `2026-07`. */
  apiVersion?: string
  fetch?: typeof fetch
}

const NAME = 'pinecone'
// Vector only: no `text` (ADR 0017).
const SUPPORTS: readonly Feature[] = ['vector', 'filters']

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

/** Moves a `not` down to the leaves. Pinecone `$not` wraps one field clause only. */
function negate(filter: Filter): Filter {
  if ('and' in filter) return { or: filter.and.map(negate) }
  if ('or' in filter) return { and: filter.or.map(negate) }
  if ('not' in filter) return filter.not
  return { ...filter, op: INVERSE[filter.op] } as Filter
}

const OPS = {
  eq: '$eq',
  neq: '$ne',
  in: '$in',
  nin: '$nin',
  lt: '$lt',
  lte: '$lte',
  gt: '$gt',
  gte: '$gte',
}

/** Translates a `Filter` to the metadata filter of Pinecone. */
export function pineconeFilter(filter: Filter): Record<string, unknown> {
  if ('and' in filter) return { $and: filter.and.map(pineconeFilter) }
  if ('or' in filter) return { $or: filter.or.map(pineconeFilter) }
  if ('not' in filter) return pineconeFilter(negate(filter.not))
  return { [filter.field]: { [OPS[filter.op]]: filter.value } }
}

interface Match {
  id: string
  score?: number
  metadata?: Record<string, unknown>
}

export function pinecone(options: PineconeOptions): SearchProvider {
  const send = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args))
  const base = options.baseUrl.replace(/\/$/, '')

  async function search<T extends Doc = Doc>(
    index: string,
    query: SearchQuery,
  ): Promise<SearchResult<T>> {
    if (query.facets?.length) throw SearchError.unsupported(NAME, 'facets')
    if (query.sort?.length) throw SearchError.unsupported(NAME, 'sort')
    let vector = query.semantic?.vector
    if (!vector) {
      if (!options.embed || query.q === '') throw SearchError.unsupported(NAME, 'text')
      vector = await options.embed(query.q)
    }
    const page = query.page ?? 1
    const perPage = query.perPage ?? 20
    // shortcut: Pinecone has no offset, so page n asks for n pages of matches. topK is at most 10000.
    const payload = {
      vector,
      topK: page * perPage,
      includeMetadata: true,
      ...(query.filter ? { filter: pineconeFilter(query.filter) } : {}),
    }
    let response: Response
    try {
      response = await send(`${base}/${encodeURIComponent(index)}/query`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Pinecone-Api-Version': options.apiVersion ?? '2026-07',
        },
        body: JSON.stringify(payload),
        ...(query.signal ? { signal: query.signal } : {}),
      })
    } catch (cause) {
      if (query.signal?.aborted) throw cause
      throw new SearchError('network', 'pinecone: the request failed.', { provider: NAME, cause })
    }
    const text = await response.text()
    let raw: { matches?: Match[]; message?: string } | undefined
    try {
      raw = JSON.parse(text) as typeof raw
    } catch {
      raw = undefined
    }
    if (!response.ok)
      throw new SearchError(
        SearchError.kindOf(response.status),
        `pinecone: ${raw?.message ?? (text || `HTTP ${response.status}`)}`,
        { provider: NAME, status: response.status, raw: raw ?? text },
      )
    const matches = raw?.matches ?? []
    return {
      hits: matches.slice((page - 1) * perPage, page * perPage).map(match => ({
        id: match.id,
        document: { ...match.metadata, id: match.id } as unknown as T,
        score: match.score ?? null,
        highlights: {},
        raw: match,
      })),
      // Pinecone gives the nearest matches, not a count.
      total: matches.length,
      totalExact: false,
      page,
      perPage,
      facets: {},
      tookMs: null,
      raw,
    }
  }

  return {
    name: NAME,
    supports: SUPPORTS,
    search,
    // Pinecone has no multi-search. The searches run at the same time.
    multiSearch: (requests: SearchRequest[]) =>
      Promise.all(requests.map(r => search(r.index, r.query))),
  }
}
