// Indexers (plan decision 9): a document mapper, upsert and delete in batches, and a reindex
// task that is also a job of a command. Each engine calls its REST API with `fetch`.
//
// - Typesense documents: https://typesense.org/docs/latest/api/documents.html
// - Meilisearch add or replace documents:
//   https://www.meilisearch.com/docs/reference/api/documents/add-or-replace-documents
// - Meilisearch delete documents by batch:
//   https://www.meilisearch.com/docs/reference/api/documents/delete-documents-by-batch
// - Meilisearch get task: https://www.meilisearch.com/docs/reference/api/async-task-management/get-task
import type { Doc } from '@scribe-ts/core'

/** A document of an index: an `id` and the fields that the engine stores. */
export type IndexDocument = Doc & Record<string, unknown>

type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

/** One search engine of an indexer. */
export interface IndexEngine {
  readonly name: string
  /** Inserts the documents, or replaces the documents with the same ids. */
  upsert(docs: IndexDocument[]): Promise<void>
  delete(ids: string[]): Promise<void>
}

/** Where a reindex reads the records of the host. */
export interface IndexSource<R> {
  count(): Promise<number>
  batches(size: number): AsyncIterable<R[]>
}

export interface IndexerOptions<R> {
  engine: IndexEngine
  /** Makes the document of a record. Leave out each field that a user may not find. */
  map(record: R): IndexDocument | Promise<IndexDocument>
  /** The number of documents in one request. The default is 100. */
  batchSize?: number
}

export interface Indexer<R> {
  upsert(records: R[]): Promise<void>
  delete(ids: string[]): Promise<void>
  /**
   * Sends all records of the source again. It yields the progress from 0 to 1, so it is also
   * the job of a command: `job: () => indexer.reindex(source)` (ADR 0013).
   */
  reindex(source: IndexSource<R>): AsyncGenerator<number, { count: number }, void>
}

function* chunks<T>(items: T[], size: number): Generator<T[]> {
  for (let i = 0; i < items.length; i += size) yield items.slice(i, i + size)
}

/** Defines an indexer for the records of one model of the host. */
export function defineIndexer<R>(options: IndexerOptions<R>): Indexer<R> {
  const size = options.batchSize ?? 100
  const map = (records: R[]) => Promise.all(records.map(record => options.map(record)))
  return {
    async upsert(records) {
      for (const batch of chunks(records, size)) await options.engine.upsert(await map(batch))
    },
    async delete(ids) {
      for (const batch of chunks(ids, size)) await options.engine.delete(batch)
    },
    async *reindex(source) {
      const total = await source.count()
      let count = 0
      for await (const batch of source.batches(size)) {
        await options.engine.upsert(await map(batch))
        count += batch.length
        yield total === 0 ? 1 : Math.min(1, count / total)
      }
      return { count }
    },
  }
}

async function failed(engine: string, response: Response): Promise<Error> {
  return new Error(`${engine}: HTTP ${response.status} ${await response.text()}`)
}

export interface TypesenseEngineOptions {
  /** For example `http://localhost:8108`. */
  url: string
  /** An admin key: an indexer writes. Keep it on the server. */
  apiKey: string
  collection: string
  fetch?: Fetch
}

// Typesense: "To delete multiple documents by ID, you can use filter_by=id: [id1, id2, id3]".
const TYPESENSE_ID = /^[A-Za-z0-9_-]+$/

export function typesenseEngine(options: TypesenseEngineOptions): IndexEngine {
  const fetchFn = options.fetch ?? ((input, init) => fetch(input, init))
  const base = `${options.url.replace(/\/$/, '')}/collections/${encodeURIComponent(options.collection)}/documents`
  const headers = { 'X-TYPESENSE-API-KEY': options.apiKey }
  return {
    name: 'typesense',
    async upsert(docs) {
      const response = await fetchFn(`${base}/import?action=upsert`, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'text/plain' },
        body: docs.map(doc => JSON.stringify(doc)).join('\n'),
      })
      if (!response.ok) throw await failed('typesense', response)
      // The import answers 200 even when a line fails, so each line is checked.
      const errors = (await response.text())
        .split('\n')
        .filter(line => line.trim())
        .map(line => JSON.parse(line) as { success: boolean; error?: string })
        .filter(line => !line.success)
      if (errors.length > 0)
        throw new Error(`typesense: ${errors.length} documents failed: ${errors[0]?.error ?? ''}`)
    },
    async delete(ids) {
      const bad = ids.find(id => !TYPESENSE_ID.test(id))
      if (bad !== undefined)
        throw new Error(`typesense: the id ${JSON.stringify(bad)} cannot go in a filter`)
      const params = new URLSearchParams({
        filter_by: `id: [${ids.join(', ')}]`,
        batch_size: String(ids.length),
      })
      const response = await fetchFn(`${base}?${params}`, { method: 'DELETE', headers })
      if (!response.ok) throw await failed('typesense', response)
    },
  }
}

export interface MeilisearchEngineOptions {
  /** For example `http://localhost:7700`. */
  url: string
  /** A key that can add and delete documents. Keep it on the server. */
  apiKey: string
  index: string
  /** The primary key of the index. The default is `id`. */
  primaryKey?: string
  /** True (the default): wait until the task of each request is done, and throw if it failed. */
  wait?: boolean
  /** The time between two checks of a task, in milliseconds. The default is 100. */
  pollMs?: number
  fetch?: Fetch
}

interface MeiliTask {
  taskUid?: number
  uid?: number
  status: 'enqueued' | 'processing' | 'succeeded' | 'failed' | 'canceled'
  error?: { message: string; code: string } | null
}

export function meilisearchEngine(options: MeilisearchEngineOptions): IndexEngine {
  const fetchFn = options.fetch ?? ((input, init) => fetch(input, init))
  const root = options.url.replace(/\/$/, '')
  const base = `${root}/indexes/${encodeURIComponent(options.index)}/documents`
  const headers = { Authorization: `Bearer ${options.apiKey}`, 'content-type': 'application/json' }

  async function send(url: string, body: unknown) {
    const response = await fetchFn(url, { method: 'POST', headers, body: JSON.stringify(body) })
    if (!response.ok) throw await failed('meilisearch', response)
    const task = (await response.json()) as MeiliTask
    if (options.wait === false) return
    for (;;) {
      const poll = await fetchFn(`${root}/tasks/${task.taskUid}`, { headers })
      if (!poll.ok) throw await failed('meilisearch', poll)
      const state = (await poll.json()) as MeiliTask
      if (state.status === 'succeeded') return
      if (state.status === 'failed' || state.status === 'canceled')
        throw new Error(
          `meilisearch: task ${task.taskUid} ${state.status}: ${state.error?.message ?? ''}`,
        )
      await new Promise(resolve => setTimeout(resolve, options.pollMs ?? 100))
    }
  }

  return {
    name: 'meilisearch',
    upsert: docs =>
      send(`${base}?${new URLSearchParams({ primaryKey: options.primaryKey ?? 'id' })}`, docs),
    delete: ids => send(`${base}/delete-batch`, ids),
  }
}
