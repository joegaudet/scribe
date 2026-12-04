import { describe, expect, it } from 'vitest'
import { SearchError } from '@scribe-ts/core'
import { pinecone, pineconeFilter } from '../src/index.ts'

function canned(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = []
  const fetch = (url: string | URL | Request, init: RequestInit = {}) => {
    calls.push({ url: String(url), init })
    return Promise.resolve(
      new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }),
    )
  }
  return { calls, fetch: fetch as typeof globalThis.fetch }
}

const MATCHES = {
  matches: [1, 2, 3, 4, 5].map(n => ({
    id: String(n),
    score: 1 - n / 10,
    metadata: { title: `T${n}` },
  })),
  namespace: '',
  usage: { readUnits: 5 },
}
const bodyOf = (call: { init: RequestInit } | undefined) => JSON.parse(String(call?.init.body))

describe('pineconeFilter', () => {
  it('translates each operator, and pushes not down to the leaves', () => {
    expect(pineconeFilter({ field: 'genre', op: 'eq', value: 'a' })).toEqual({
      genre: { $eq: 'a' },
    })
    expect(pineconeFilter({ field: 'year', op: 'nin', value: [1, 2] })).toEqual({
      year: { $nin: [1, 2] },
    })
    expect(
      pineconeFilter({
        not: {
          and: [
            { field: 'g', op: 'in', value: ['a'] },
            { field: 'year', op: 'lte', value: 9 },
          ],
        },
      }),
    ).toEqual({ $or: [{ g: { $nin: ['a'] } }, { year: { $gt: 9 } }] })
  })
})

describe('pinecone()', () => {
  it('declares vector and filters, not text', () => {
    expect(pinecone({ baseUrl: '' }).supports).toEqual(['vector', 'filters'])
  })

  it('sends the vector to the index path of the proxy, and gives the page of matches', async () => {
    const { calls, fetch } = canned(200, MATCHES)
    const provider = pinecone({ baseUrl: '/pinecone/', fetch })
    const result = await provider.search('books', {
      q: '',
      semantic: { vector: [1, 0] },
      page: 2,
      perPage: 2,
    })
    expect(calls[0]?.url).toBe('/pinecone/books/query')
    expect(new Headers(calls[0]?.init.headers).get('x-pinecone-api-version')).toBe('2026-07')
    expect(bodyOf(calls[0])).toEqual({ vector: [1, 0], topK: 4, includeMetadata: true })
    expect(result.hits.map(h => [h.id, h.document])).toEqual([
      ['3', { id: '3', title: 'T3' }],
      ['4', { id: '4', title: 'T4' }],
    ])
    expect([result.page, result.perPage, result.totalExact]).toEqual([2, 2, false])
  })

  it('embeds the typed words with the embed() of the host', async () => {
    const { calls, fetch } = canned(200, MATCHES)
    await pinecone({ baseUrl: '', fetch, embed: t => Promise.resolve([t.length]) }).search(
      'books',
      { q: 'abc' },
    )
    expect(bodyOf(calls[0]).vector).toEqual([3])
  })

  it('throws unsupported for typed words with no embed(), for facets and for sort', async () => {
    const provider = pinecone({ baseUrl: '', fetch: canned(200, MATCHES).fetch })
    await expect(provider.search('books', { q: 'abc' })).rejects.toMatchObject({
      kind: 'unsupported',
    })
    await expect(
      provider.search('books', { q: '', semantic: { vector: [1] }, facets: ['g'] }),
    ).rejects.toMatchObject({ kind: 'unsupported' })
    await expect(
      provider.search('books', {
        q: '',
        semantic: { vector: [1] },
        sort: [{ field: 'g', direction: 'asc' }],
      }),
    ).rejects.toMatchObject({ kind: 'unsupported' })
  })

  it('maps the status to a SearchError kind, also for a plain-text body', async () => {
    const auth = pinecone({ baseUrl: '', fetch: canned(401, 'Unauthorized').fetch })
    await expect(auth.search('books', { q: '', semantic: { vector: [1] } })).rejects.toMatchObject({
      kind: 'auth',
      status: 401,
    })
    const bad = pinecone({
      baseUrl: '',
      fetch: canned(400, { code: 3, message: 'Vector dimension 1 does not match', details: [] })
        .fetch,
    })
    await expect(bad.search('books', { q: '', semantic: { vector: [1] } })).rejects.toMatchObject({
      kind: 'bad-query',
      message: 'pinecone: Vector dimension 1 does not match',
    })
    const down = pinecone({ baseUrl: '', fetch: () => Promise.reject(new TypeError('x')) })
    const error = await down
      .search('books', { q: '', semantic: { vector: [1] } })
      .catch((e: unknown) => e)
    expect(error).toBeInstanceOf(SearchError)
    expect((error as SearchError).kind).toBe('network')
  })
})
