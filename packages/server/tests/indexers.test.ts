// The indexers on recorded answers of each engine. No network: each test gives `fetch`.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  defineIndexer,
  meilisearchEngine,
  typesenseEngine,
  type IndexEngine,
} from '../src/index.ts'

const fixture = (name: string) =>
  readFileSync(join(import.meta.dirname, 'fixtures/indexers', name), 'utf8')

/** A fetch that answers each request with the next recorded answer, and keeps the requests. */
function recorded(...answers: [number, string][]) {
  const requests: { method: string; url: string; headers: Headers; body: string }[] = []
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    requests.push({
      method: request.method,
      url: request.url,
      headers: request.headers,
      body: await request.text(),
    })
    const [status, body] = answers.shift() ?? [500, '']
    return new Response(body, { status })
  }
  return { fetch, requests }
}

interface Book {
  key: number
  name: string
  secret: string
}

describe('defineIndexer', () => {
  const memory = () => {
    const calls: string[] = []
    const engine: IndexEngine = {
      name: 'memory',
      upsert: async docs => void calls.push(`upsert ${docs.map(d => d.id).join(',')}`),
      delete: async ids => void calls.push(`delete ${ids.join(',')}`),
    }
    return { calls, engine }
  }

  it('maps records to documents and sends them in batches', async () => {
    const { calls, engine } = memory()
    const indexer = defineIndexer<Book>({
      engine,
      batchSize: 2,
      map: book => ({ id: String(book.key), title: book.name }),
    })
    await indexer.upsert([1, 2, 3].map(key => ({ key, name: `B${key}`, secret: 'x' })))
    await indexer.delete(['1', '2', '3'])
    expect(calls).toEqual(['upsert 1,2', 'upsert 3', 'delete 1,2', 'delete 3'])
  })

  it('reindexes from a source as a job that yields its progress', async () => {
    const { calls, engine } = memory()
    const indexer = defineIndexer<Book>({
      engine,
      batchSize: 2,
      map: book => ({ id: String(book.key) }),
    })
    const books = [1, 2, 3, 4, 5].map(key => ({ key, name: '', secret: '' }))
    const job = indexer.reindex({
      count: async () => books.length,
      async *batches(size) {
        for (let i = 0; i < books.length; i += size) yield books.slice(i, i + size)
      },
    })
    const progress: number[] = []
    let next = await job.next()
    while (!next.done) {
      progress.push(next.value)
      next = await job.next()
    }
    expect(progress).toEqual([0.4, 0.8, 1])
    expect(next.value).toEqual({ count: 5 })
    expect(calls).toEqual(['upsert 1,2', 'upsert 3,4', 'upsert 5'])
  })
})

describe('typesenseEngine', () => {
  it('imports documents as JSONL with action=upsert', async () => {
    const { fetch, requests } = recorded([200, fixture('typesense-import.jsonl')])
    const engine = typesenseEngine({
      url: 'http://ts:8108/',
      apiKey: 'k',
      collection: 'books',
      fetch,
    })
    await engine.upsert([
      { id: '1', title: 'Dune' },
      { id: '2', title: 'Foundation' },
    ])
    expect(requests[0]).toMatchObject({
      method: 'POST',
      url: 'http://ts:8108/collections/books/documents/import?action=upsert',
      body: '{"id":"1","title":"Dune"}\n{"id":"2","title":"Foundation"}',
    })
    expect(requests[0]?.headers.get('x-typesense-api-key')).toBe('k')
  })

  it('throws when a line of the import failed, though the status is 200', async () => {
    const { fetch } = recorded([200, fixture('typesense-import-error.jsonl')])
    const engine = typesenseEngine({
      url: 'http://ts:8108',
      apiKey: 'k',
      collection: 'books',
      fetch,
    })
    await expect(engine.upsert([{ id: '1' }, { id: '2' }])).rejects.toThrow(/Bad JSON/)
  })

  it('deletes documents by a filter on the ids', async () => {
    const { fetch, requests } = recorded([200, '{"num_deleted": 2}'])
    const engine = typesenseEngine({
      url: 'http://ts:8108',
      apiKey: 'k',
      collection: 'books',
      fetch,
    })
    await engine.delete(['1', '2'])
    const url = new URL(requests[0]?.url ?? '')
    expect(requests[0]?.method).toBe('DELETE')
    expect(url.pathname).toBe('/collections/books/documents')
    expect(url.searchParams.get('filter_by')).toBe('id: [1, 2]')
  })

  it('refuses an id that the filter syntax cannot hold', async () => {
    const { fetch } = recorded()
    const engine = typesenseEngine({
      url: 'http://ts:8108',
      apiKey: 'k',
      collection: 'books',
      fetch,
    })
    await expect(engine.delete(['a, b'])).rejects.toThrow(/id/)
  })
})

describe('meilisearchEngine', () => {
  it('adds or replaces documents and waits for the task', async () => {
    const { fetch, requests } = recorded(
      [202, fixture('meilisearch-task-enqueued.json')],
      [200, fixture('meilisearch-task-processing.json')],
      [200, fixture('meilisearch-task-succeeded.json')],
    )
    const engine = meilisearchEngine({
      url: 'http://meili:7700',
      apiKey: 'k',
      index: 'books',
      fetch,
      pollMs: 0,
    })
    await engine.upsert([{ id: '1', title: 'Dune' }])
    expect(requests.map(r => `${r.method} ${r.url}`)).toEqual([
      'POST http://meili:7700/indexes/books/documents?primaryKey=id',
      'GET http://meili:7700/tasks/147',
      'GET http://meili:7700/tasks/147',
    ])
    expect(JSON.parse(requests[0]?.body ?? '')).toEqual([{ id: '1', title: 'Dune' }])
    expect(requests[0]?.headers.get('authorization')).toBe('Bearer k')
  })

  it('throws the error of a failed task', async () => {
    const { fetch } = recorded(
      [202, fixture('meilisearch-task-enqueued.json')],
      [200, fixture('meilisearch-task-failed.json')],
    )
    const engine = meilisearchEngine({
      url: 'http://meili:7700',
      apiKey: 'k',
      index: 'books',
      fetch,
      pollMs: 0,
    })
    await expect(engine.upsert([{ id: '1' }])).rejects.toThrow(/primary key/)
  })

  it('deletes documents by batch', async () => {
    const { fetch, requests } = recorded(
      [202, fixture('meilisearch-task-enqueued.json')],
      [200, fixture('meilisearch-task-succeeded.json')],
    )
    const engine = meilisearchEngine({
      url: 'http://meili:7700',
      apiKey: 'k',
      index: 'books',
      fetch,
      pollMs: 0,
    })
    await engine.delete(['1', '2'])
    expect(requests[0]).toMatchObject({
      method: 'POST',
      url: 'http://meili:7700/indexes/books/documents/delete-batch',
      body: '["1","2"]',
    })
  })
})
