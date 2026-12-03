// The Elasticsearch engine of `docker/docker-compose.yml`. `opensearch.ts` uses `engine()` too.
// Set `SCRIBE_RECORD=1` to write the fixtures of `packages/elasticsearch/tests` again.
import { elasticsearch, type Flavor } from '../../../elasticsearch/src/index.ts'
import { BOOKS, type ProviderEntry } from '../../src/index.ts'
import { fixtures, recorder } from './typesense.ts'

/** Loads the books into Elasticsearch or OpenSearch at the URL of the `variable`. */
export function engine(flavor: Flavor, variable: string): ProviderEntry {
  const url = () => process.env[variable] ?? ''
  const recording = recorder(fixtures('elasticsearch', flavor))
  const admin = async (path: string, method: string, body?: string, type = 'application/json') => {
    const response = await fetch(`${url()}${path}`, {
      method,
      headers: { 'Content-Type': type },
      ...(body === undefined ? {} : { body }),
    })
    if (!response.ok && method !== 'DELETE') throw new Error(`${flavor}: ${await response.text()}`)
  }
  const vector =
    flavor === 'opensearch'
      ? // The `filter` of a knn query needs the lucene or faiss engine.
        {
          type: 'knn_vector',
          dimension: 64,
          method: { name: 'hnsw', engine: 'lucene', space_type: 'cosinesimil' },
        }
      : { type: 'dense_vector', dims: 64, index: true, similarity: 'cosine' }
  return {
    name: flavor,
    requires: [variable],
    timeout: 120,
    async setup() {
      await admin('/books', 'DELETE')
      await admin(
        '/books',
        'PUT',
        JSON.stringify({
          ...(flavor === 'opensearch' ? { settings: { 'index.knn': true } } : {}),
          mappings: {
            properties: {
              title: { type: 'text' },
              author: { type: 'text', fields: { keyword: { type: 'keyword' } } },
              genre: { type: 'keyword' },
              year: { type: 'integer' },
              pages: { type: 'integer' },
              embedding: vector,
            },
          },
        }),
      )
      const lines = BOOKS.flatMap(book => [
        JSON.stringify({ index: { _index: 'books', _id: book.id } }),
        JSON.stringify(book),
      ])
      await admin('/_bulk?refresh=true', 'POST', lines.join('\n') + '\n', 'application/x-ndjson')
    },
    make: () =>
      elasticsearch({
        baseUrl: url(),
        flavor,
        fetch: recording.fetch,
        fields: { books: ['title', 'author'] },
        keywordFields: { author: 'author.keyword' },
      }),
    async teardown() {
      recording.save()
      await admin('/books', 'DELETE')
    },
  }
}

/** Elasticsearch in Docker. It runs when `ELASTICSEARCH_URL` is set. */
export default engine('elasticsearch', 'ELASTICSEARCH_URL')
