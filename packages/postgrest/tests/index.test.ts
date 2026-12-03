import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { beforeAll, describe, expect, it } from 'vitest'
import { SearchError } from '@scribe-ts/core'
import { searchCases } from '../../conformance/src/index.ts'
import { loadBooks } from '../../server/tests/conformance/books.ts'
import { SEARCH_MIGRATION, postgrest } from '../src/index.ts'
import { postgrestStandIn } from './postgrest-stand-in.ts'

const fixture = (name: string) => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8')

function recorded(status: number, body: string) {
  const requests: Request[] = []
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push(new Request(input, init))
    return new Response(body, { status, headers: { 'content-type': 'application/json' } })
  }
  return { fetch, requests }
}

describe('postgrest (recorded answers)', () => {
  it('calls POST /rpc/scribe_search with the index and the query', async () => {
    const { fetch, requests } = recorded(200, fixture('dune.json'))
    const provider = postgrest({
      url: 'https://db.test/rest/v1/',
      fetch,
      headers: { apikey: 'anon-key' },
      schema: 'api',
    })
    const result = await provider.search('books', { q: 'dune', facets: ['genre'] })
    const request = requests[0] as Request
    expect(request.method).toBe('POST')
    expect(request.url).toBe('https://db.test/rest/v1/rpc/scribe_search')
    expect(request.headers.get('content-type')).toBe('application/json')
    expect(request.headers.get('apikey')).toBe('anon-key')
    expect(request.headers.get('content-profile')).toBe('api')
    expect(await request.json()).toEqual({
      request: { index: 'books', query: { q: 'dune', facets: ['genre'] } },
    })
    expect(result.hits[0]?.highlights).toEqual({ title: [{ text: 'Dune', match: true }] })
    expect(result.hits[0]?.raw).toEqual(JSON.parse(fixture('dune.json')).hits[0])
    expect(result.raw).toEqual(JSON.parse(fixture('dune.json')))
    expect(result.total).toBe(1)
  })

  it('maps PT404 to a not-found SearchError', async () => {
    const { fetch } = recorded(404, fixture('no-index.json'))
    await expect(
      postgrest({ url: 'https://db.test', fetch }).search('nope', { q: '' }),
    ).rejects.toMatchObject({ kind: 'not-found', provider: 'postgrest', status: 404 })
  })

  it('maps the hint unsupported to an unsupported SearchError', async () => {
    const { fetch } = recorded(422, fixture('unsupported.json'))
    const caught = await postgrest({ url: 'https://db.test', fetch })
      .search('books', { q: '', semantic: { vector: [1] } })
      .catch((error: unknown) => error)
    expect(caught).toBeInstanceOf(SearchError)
    expect(caught).toMatchObject({ kind: 'unsupported' })
  })
})

describe('postgrest on the shipped SQL function (PGlite)', () => {
  const db = new PGlite({ extensions: { pg_trgm } })
  const provider = postgrest({ url: 'http://postgrest.test', fetch: postgrestStandIn(db) })
  beforeAll(async () => {
    await loadBooks({ query: (text, params) => db.query(text, params as unknown[]) })
    await db.exec(SEARCH_MIGRATION)
    await db.query(
      `INSERT INTO scribe_search_indexes (name, table_name, searchable, facets, sortable)
       VALUES ('books', 'books', '{title,author}', '{genre,author}', '{year,pages}')`,
    )
  }, 60_000)

  it('ships the migration as a SQL file', () => {
    const file = readFileSync(
      join(import.meta.dirname, '../migrations/0001_scribe_search.sql'),
      'utf8',
    )
    expect(file).toBe(SEARCH_MIGRATION)
  })

  for (const testCase of searchCases())
    if (testCase.requires.every(feature => provider.supports.includes(feature)))
      it(testCase.name, () => testCase.run(provider))

  it('refuses a filter on a field that the index does not have', async () => {
    await expect(
      provider.search('books', { q: '', filter: { field: 'colour', op: 'eq', value: 'red' } }),
    ).rejects.toMatchObject({ kind: 'bad-query' })
  })
})
