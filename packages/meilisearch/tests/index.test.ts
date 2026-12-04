import { describe, expect, it } from 'vitest'
import { SearchError } from '@scribe-ts/core'
import { filterExpression, meilisearch } from '../src/index.ts'

function canned(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = []
  const fetch = (url: string | URL | Request, init: RequestInit = {}) => {
    calls.push({ url: String(url), init })
    return Promise.resolve(new Response(JSON.stringify(body), { status }))
  }
  return { calls, fetch: fetch as typeof globalThis.fetch }
}

const EMPTY = { hits: [], totalHits: 0, page: 1, hitsPerPage: 20, processingTimeMs: 1 }
const bodyOf = (call: { init: RequestInit } | undefined) => JSON.parse(String(call?.init.body))

describe('filterExpression', () => {
  it('translates each operator, and quotes strings', () => {
    expect(filterExpression({ field: 'genre', op: 'eq', value: 'mystery' })).toBe(
      'genre = "mystery"',
    )
    expect(filterExpression({ field: 'a', op: 'neq', value: 'say "hi"' })).toBe(
      'a != "say \\"hi\\""',
    )
    expect(filterExpression({ field: 'genre', op: 'in', value: ['a', 'b'] })).toBe(
      'genre IN ["a", "b"]',
    )
    expect(filterExpression({ field: 'year', op: 'nin', value: [1, 2] })).toBe('year NOT IN [1, 2]')
    expect(filterExpression({ field: 'year', op: 'lte', value: 1900 })).toBe('year <= 1900')
  })

  it('groups and, or and not', () => {
    expect(
      filterExpression({
        and: [
          { field: 'genre', op: 'eq', value: 'classic' },
          {
            not: {
              or: [
                { field: 'x', op: 'eq', value: true },
                { field: 'y', op: 'gt', value: 2 },
              ],
            },
          },
        ],
      }),
    ).toBe('(genre = "classic" AND NOT ((x = true OR y > 2)))')
  })
})

describe('meilisearch()', () => {
  it('sends one search with the key as a bearer token', async () => {
    const { calls, fetch } = canned(200, EMPTY)
    const provider = meilisearch({ baseUrl: 'http://m:7700/', apiKey: 'k', fetch })
    await provider.search('books', {
      q: 'dune',
      page: 2,
      perPage: 5,
      sort: [{ field: 'year', direction: 'desc' }],
      facets: ['genre'],
      fields: ['title'],
    })
    expect(calls[0]?.url).toBe('http://m:7700/indexes/books/search')
    expect(new Headers(calls[0]?.init.headers).get('authorization')).toBe('Bearer k')
    expect(bodyOf(calls[0])).toMatchObject({
      q: 'dune',
      page: 2,
      hitsPerPage: 5,
      sort: ['year:desc'],
      facets: ['genre'],
      attributesToSearchOn: ['title'],
      attributesToHighlight: ['title'],
    })
  })

  it('sends a vector search with semanticRatio 1, and a hybrid search with the ratio', async () => {
    const { calls, fetch } = canned(200, EMPTY)
    const provider = meilisearch({ baseUrl: '', fetch, embedder: 'mini' })
    await provider.search('books', { q: '', semantic: { vector: [1] } })
    await provider.search('books', { q: 'dune', semantic: { vector: [1], ratio: 0.2 } })
    expect(bodyOf(calls[0])).toMatchObject({
      vector: [1],
      hybrid: { embedder: 'mini', semanticRatio: 1 },
    })
    expect(bodyOf(calls[1])).toMatchObject({
      q: 'dune',
      hybrid: { embedder: 'mini', semanticRatio: 0.2 },
    })
  })

  it('throws unsupported for typo: false, which Meilisearch cannot do for one search', async () => {
    const provider = meilisearch({ baseUrl: '', fetch: canned(200, EMPTY).fetch })
    expect(provider.supports).not.toContain('typo')
    await expect(provider.search('books', { q: 'x', typo: false })).rejects.toMatchObject({
      kind: 'unsupported',
    })
  })

  it('maps the status to a SearchError kind, with the message of the engine', async () => {
    const missing = meilisearch({
      baseUrl: '',
      fetch: canned(404, { message: 'Index `nope` not found.', code: 'index_not_found' }).fetch,
    })
    await expect(missing.search('nope', { q: '' })).rejects.toMatchObject({
      kind: 'not-found',
      message: 'meilisearch: Index `nope` not found.',
    })
    const down = meilisearch({ baseUrl: '', fetch: () => Promise.reject(new TypeError('x')) })
    const error = await down.search('books', { q: '' }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(SearchError)
    expect((error as SearchError).kind).toBe('network')
  })
})
