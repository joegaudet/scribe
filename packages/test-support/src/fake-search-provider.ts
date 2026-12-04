import {
  FEATURES,
  SearchError,
  type Doc,
  type Embed,
  type Feature,
  type Filter,
  type HighlightPart,
  type Hit,
  type SearchProvider,
  type SearchQuery,
  type SearchRequest,
  type SearchResult,
} from '@scribe-ts/core'

export interface FakeIndex {
  schema: {
    searchable: readonly string[]
    facets?: readonly string[]
    sortable?: readonly string[]
    /** The field with the vector of each document, for vector search. */
    vector?: string
  }
  docs: Doc[]
}

export interface FakeSearchOptions {
  /** The features that the fake says it has. The default is all except hybrid and geo. */
  supports?: Feature[]
  /** A delay in milliseconds before each answer, to test loading states. */
  delay?: number
  /** Makes the next searches fail with this error, once each. */
  failures?: SearchError[]
  /** Makes the query vector when `semantic` has no `vector`. */
  embed?: Embed
}

/** A field of a document, by name. */
const read = (doc: Doc, name: string): unknown => (doc as unknown as Record<string, unknown>)[name]

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []

/** The edit distance of two words, stopped at 2. */
function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 2
  const row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0] as number
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const current = row[j] as number
      row[j] = Math.min(
        (row[j] as number) + 1,
        (row[j - 1] as number) + 1,
        previous + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
      previous = current
    }
  }
  return Math.min(row[b.length] as number, 2)
}

/**
 * An in-memory search provider for tests, stories and demos. It has the whole query model:
 * filters, facets, highlights, sort, pages and typo tolerance (one edit). Every query word
 * must match a word of a searchable field. The last query word also matches as a prefix.
 * It passes the search suite of `@scribe-ts/conformance`.
 */
export class FakeSearchProvider implements SearchProvider {
  readonly name = 'fake'
  readonly supports: readonly Feature[]
  /** Each query that the fake got, in order. */
  readonly queries: SearchRequest[] = []
  private failures: SearchError[]

  constructor(
    private readonly indexes: Record<string, FakeIndex>,
    private readonly options: FakeSearchOptions = {},
  ) {
    this.supports = options.supports ?? FEATURES.filter(f => !['hybrid', 'geo'].includes(f))
    this.failures = [...(options.failures ?? [])]
  }

  async multiSearch(requests: SearchRequest[]): Promise<SearchResult[]> {
    return Promise.all(requests.map(request => this.search(request.index, request.query)))
  }

  async search<T extends Doc = Doc>(
    indexName: string,
    query: SearchQuery,
  ): Promise<SearchResult<T>> {
    this.queries.push({ index: indexName, query })
    if (this.options.delay) await this.wait(this.options.delay, query.signal)
    query.signal?.throwIfAborted()
    const failure = this.failures.shift()
    if (failure) throw failure
    const index = this.indexes[indexName]
    if (!index)
      throw new SearchError('not-found', `No index ${indexName}`, {
        provider: this.name,
        status: 404,
      })
    for (const feature of this.needs(query))
      if (!this.supports.includes(feature)) throw SearchError.unsupported(this.name, feature)

    const fields = query.fields ?? [...index.schema.searchable]
    const terms = words(query.q)
    const typo = query.typo ?? true
    const vector = await this.queryVector(index, query)
    const filtered = index.docs.filter(doc => !query.filter || matches(doc, query.filter))
    const scored = vector
      ? filtered.map(doc => ({ doc, score: cosine(vector, read(doc, index.schema.vector ?? '')) }))
      : filtered
          .map(doc => ({ doc, score: this.score(doc, fields, terms, typo) }))
          .filter(entry => terms.length === 0 || entry.score > 0)

    const facets: SearchResult['facets'] = {}
    for (const field of query.facets ?? []) {
      const counts = new Map<string, number>()
      for (const { doc } of scored) {
        const value = read(doc, field)
        for (const item of Array.isArray(value) ? value : [value])
          if (item !== undefined && item !== null)
            counts.set(String(item), (counts.get(String(item)) ?? 0) + 1)
      }
      facets[field] = [...counts]
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
    }

    const sort = query.sort ?? []
    scored.sort((a, b) => {
      for (const { field, direction } of sort) {
        const order = compare(read(a.doc, field), read(b.doc, field))
        if (order !== 0) return direction === 'asc' ? order : -order
      }
      return b.score - a.score || compare(a.doc.id, b.doc.id)
    })

    const page = Math.max(1, query.page ?? 1)
    const perPage = Math.max(1, query.perPage ?? 20)
    const highlightFields = query.highlight === false ? [] : (query.highlight ?? fields)
    const hits: Hit<T>[] = scored
      .slice((page - 1) * perPage, page * perPage)
      .map(({ doc, score }) => ({
        id: doc.id,
        document: doc as T,
        score,
        highlights: Object.fromEntries(
          highlightFields
            .filter(field => typeof read(doc, field) === 'string')
            .map(field => [field, highlight(String(read(doc, field)), terms, typo)]),
        ) as Hit<T>['highlights'],
        raw: { doc, score },
      }))
    return {
      hits,
      total: scored.length,
      totalExact: true,
      page,
      perPage,
      facets,
      tookMs: 0,
      raw: { query },
    }
  }

  private needs(query: SearchQuery): Feature[] {
    const needs: Feature[] = []
    if (query.filter) needs.push('filters')
    if (query.facets?.length) needs.push('facets')
    if (query.sort?.length) needs.push('sort')
    // Typed words and a given vector together are a hybrid search. Typed words alone are
    // embedded, so that is a vector search.
    if (query.semantic)
      needs.push(query.semantic.vector && words(query.q).length > 0 ? 'hybrid' : 'vector')
    return needs
  }

  /** The query vector of a vector search, or null for a keyword search. */
  private async queryVector(index: FakeIndex, query: SearchQuery): Promise<number[] | null> {
    if (!query.semantic) return null
    if (!index.schema.vector) throw SearchError.unsupported(this.name, 'vector')
    if (query.semantic.vector) return query.semantic.vector
    if (!this.options.embed) throw SearchError.unsupported(this.name, 'vector')
    return this.options.embed(query.q)
  }

  /** The number of query words that match, with the weight of the field (first field highest). */
  private score(doc: Doc, fields: string[], terms: string[], typo: boolean): number {
    let total = 0
    for (const [position, term] of terms.entries()) {
      const prefix = position === terms.length - 1
      let best = 0
      for (const [rank, field] of fields.entries()) {
        const fieldWords = words(String(read(doc, field) ?? ''))
        const weight = fields.length - rank
        for (const word of fieldWords) {
          if (word === term) best = Math.max(best, 3 * weight)
          else if (prefix && word.startsWith(term)) best = Math.max(best, 2 * weight)
          else if (typo && term.length > 3 && distance(word, term) <= 1)
            best = Math.max(best, weight)
        }
      }
      if (best === 0) return 0
      total += best
    }
    // A shorter field with the same words is a closer match.
    return total + 1 / (1 + String(read(doc, fields[0] ?? '') ?? '').length)
  }

  private wait(ms: number, signal?: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, ms)
      signal?.addEventListener('abort', () => {
        clearTimeout(timer)
        reject(signal.reason)
      })
    })
  }
}

/** The cosine similarity of the query vector and the vector of a document (0 if it has none). */
function cosine(query: number[], value: unknown): number {
  if (!Array.isArray(value)) return 0
  let dot = 0
  let a = 0
  let b = 0
  for (const [i, x] of query.entries()) {
    const y = Number(value[i] ?? 0)
    dot += x * y
    a += x * x
    b += y * y
  }
  return a === 0 || b === 0 ? 0 : dot / Math.sqrt(a * b)
}

function compare(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a ?? '').localeCompare(String(b ?? ''), 'en', { numeric: true })
}

function matches(doc: Doc, filter: Filter): boolean {
  if ('and' in filter) return filter.and.every(f => matches(doc, f))
  if ('or' in filter) return filter.or.some(f => matches(doc, f))
  if ('not' in filter) return !matches(doc, filter.not)
  const value = read(doc, filter.field)
  switch (filter.op) {
    case 'eq':
      return value === filter.value
    case 'neq':
      return value !== filter.value
    case 'in':
      return filter.value.includes(value as string | number | boolean)
    case 'nin':
      return !filter.value.includes(value as string | number | boolean)
    case 'lt':
      return compare(value, filter.value) < 0
    case 'lte':
      return compare(value, filter.value) <= 0
    case 'gt':
      return compare(value, filter.value) > 0
    case 'gte':
      return compare(value, filter.value) >= 0
  }
}

/** Splits a text into parts. A word that matches a query word is a match part. */
function highlight(text: string, terms: string[], typo: boolean): HighlightPart[] {
  const parts: HighlightPart[] = []
  const add = (part: string, match: boolean) => {
    const last = parts[parts.length - 1]
    if (last && last.match === match) last.text += part
    else if (part) parts.push({ text: part, match })
  }
  for (const piece of text.split(/([\p{L}\p{N}]+)/u)) {
    const word = piece.toLowerCase()
    const match =
      /[\p{L}\p{N}]/u.test(piece) &&
      terms.some(
        (term, i) =>
          word === term ||
          (i === terms.length - 1 && word.startsWith(term)) ||
          (typo && term.length > 3 && distance(word, term) <= 1),
      )
    add(piece, match)
  }
  return parts
}
