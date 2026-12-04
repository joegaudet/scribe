import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { beforeAll, describe, expect, it } from 'vitest'
import { SearchError } from '@scribe-ts/core'
import { BOOKS_SCHEMA, searchCases } from '../../conformance/src/index.ts'
import { postgresSearch, type Queryable } from '../../server/src/index.ts'
import { conformanceServer } from '../../server/tests/conformance/app.ts'
import { loadBooks } from '../../server/tests/conformance/books.ts'
import { postgres } from '../src/index.ts'

const fixture = (name: string) => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8')

/** A fetch that answers with a recorded body and keeps the request. */
function recorded(status: number, body: string) {
  const requests: Request[] = []
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push(new Request(input, init))
    return new Response(body, { status, headers: { 'content-type': 'application/vnd.api+json' } })
  }
  return { fetch, requests }
}

describe('postgres (recorded answers)', () => {
  it('posts one search to /search-results and maps the result', async () => {
    const { fetch, requests } = recorded(200, fixture('dune.json'))
    const provider = postgres({ url: 'https://app.test/scribe/', fetch, headers: { 'x-a': 'b' } })
    const result = await provider.search('books', { q: 'dune', facets: ['genre'] })
    const request = requests[0] as Request
    expect(request.method).toBe('POST')
    expect(request.url).toBe('https://app.test/scribe/search-results')
    expect(request.headers.get('content-type')).toBe('application/vnd.api+json')
    expect(request.headers.get('x-a')).toBe('b')
    expect(await request.json()).toEqual({
      data: [
        {
          type: 'searches',
          attributes: { index: 'books', query: { q: 'dune', facets: ['genre'] } },
        },
      ],
    })
    expect(result.hits[0]).toMatchObject({ id: '1', document: { title: 'Dune' }, score: 0.11 })
    expect(result.hits[0]?.raw).toEqual(JSON.parse(fixture('dune.json')).data[0].attributes.hits[0])
    expect(result.raw).toEqual(JSON.parse(fixture('dune.json')).data[0])
    expect(result.facets).toEqual({ genre: [{ value: 'science-fiction', count: 1 }] })
  })

  it('does not send the abort signal', async () => {
    const { fetch, requests } = recorded(200, fixture('dune.json'))
    await postgres({ url: 'https://app.test/scribe', fetch }).search('books', {
      q: 'dune',
      signal: new AbortController().signal,
    })
    expect(await (requests[0] as Request).json()).toEqual({
      data: [{ type: 'searches', attributes: { index: 'books', query: { q: 'dune' } } }],
    })
  })

  it('throws an unsupported SearchError for a 422 unsupported answer', async () => {
    const { fetch } = recorded(422, fixture('unsupported.json'))
    const caught = await postgres({ url: 'https://app.test/scribe', fetch })
      .search('books', { q: '', semantic: { vector: [1] } })
      .catch((error: unknown) => error)
    expect(caught).toBeInstanceOf(SearchError)
    expect(caught).toMatchObject({ kind: 'unsupported', provider: 'postgres', status: 422 })
  })

  it('throws a network SearchError when fetch fails', async () => {
    const fetch = async () => {
      throw new TypeError('fetch failed')
    }
    await expect(
      postgres({ url: 'https://app.test/scribe', fetch }).search('books', { q: 'x' }),
    ).rejects.toMatchObject({ kind: 'network' })
  })
})

describe('postgres on the Node server (in process)', () => {
  const db = new PGlite({ extensions: { pg_trgm } })
  const pool: Queryable = { query: (text, params) => db.query(text, params as unknown[]) }
  const { vector: _vector, ...schema } = BOOKS_SCHEMA
  const search = postgresSearch({
    pool,
    indexes: { books: { table: 'books', strategy: 'fts', schema } },
  })
  const app = conformanceServer({ search: { books: { provider: search, schema } } })
  const provider = postgres({
    url: 'http://test/scribe',
    fetch: (input, init) => app.fetch(new Request(input, init)),
    supports: search.supports,
  })
  beforeAll(() => loadBooks(pool), 60_000)
  for (const testCase of searchCases())
    if (testCase.requires.every(feature => provider.supports.includes(feature)))
      it(testCase.name, () => testCase.run(provider))
})
