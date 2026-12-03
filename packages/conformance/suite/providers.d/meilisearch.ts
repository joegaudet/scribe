// The Meilisearch engine of `docker/docker-compose.yml`. Set `SCRIBE_RECORD=1` to write the
// fixtures of `packages/meilisearch/tests` again.
import { meilisearch } from '../../../meilisearch/src/index.ts'
import { BOOKS, type ProviderEntry } from '../../src/index.ts'
import { fixtures, recorder } from './typesense.ts'

const url = () => process.env['MEILISEARCH_URL'] ?? ''
const apiKey = () => process.env['MEILISEARCH_API_KEY'] ?? 'scribe-test-master-key'
const recording = recorder(fixtures('meilisearch', 'meilisearch'))

/** Sends an admin request, and waits until its task is done (settings and documents are tasks). */
async function admin(path: string, method: string, body?: unknown) {
  const headers = { Authorization: `Bearer ${apiKey()}`, 'Content-Type': 'application/json' }
  const response = await fetch(`${url()}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const { taskUid } = (await response.json()) as { taskUid?: number }
  if (taskUid === undefined) return
  for (;;) {
    const task = (await (await fetch(`${url()}/tasks/${taskUid}`, { headers })).json()) as {
      status: string
      error?: { message: string }
    }
    if (task.status === 'failed' && method !== 'DELETE')
      throw new Error(`meilisearch: ${task.error?.message}`)
    if (task.status !== 'enqueued' && task.status !== 'processing') return
    await new Promise(resolve => setTimeout(resolve, 100))
  }
}

/** Meilisearch in Docker. It runs when `MEILISEARCH_URL` is set. */
export default {
  name: 'meilisearch',
  requires: ['MEILISEARCH_URL'],
  async setup() {
    await admin('/indexes/books', 'DELETE')
    await admin('/indexes', 'POST', { uid: 'books', primaryKey: 'id' })
    await admin('/indexes/books/settings', 'PATCH', {
      searchableAttributes: ['title', 'author'],
      filterableAttributes: ['genre', 'author', 'year', 'pages'],
      sortableAttributes: ['year', 'pages'],
      embedders: { default: { source: 'userProvided', dimensions: 64 } },
    })
    await admin(
      '/indexes/books/documents',
      'POST',
      BOOKS.map(({ embedding, ...book }) => ({ ...book, _vectors: { default: embedding } })),
    )
  },
  make: () => meilisearch({ baseUrl: url(), apiKey: apiKey(), fetch: recording.fetch }),
  async teardown() {
    recording.save()
    await admin('/indexes/books', 'DELETE')
  },
} satisfies ProviderEntry
