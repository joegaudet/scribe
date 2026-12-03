import pg from 'pg'
import { postgres } from '../../../postgres/src/index.ts'
import { postgresSearch } from '../../../server/src/index.ts'
import { conformanceServer } from '../../../server/tests/conformance/app.ts'
import { loadBooks } from '../../../server/tests/conformance/books.ts'
import { BOOKS_SCHEMA, type ProviderEntry } from '../../src/index.ts'

// The `postgres` adapter on the search endpoint of the Node server, in this process. The
// server runs the `hybrid` strategy (tsvector, pg_trgm and pgvector) on SCRIBE_PG_URL. Its
// table is not `books`, because node-postgres.json loads `books` at the same time.
let pool: pg.Pool | undefined
const features = ['text', 'facets', 'highlight', 'typo', 'sort', 'filters', 'vector'] as const

export default {
  name: 'postgres (Node server, hybrid)',
  requires: ['SCRIBE_PG_URL'],
  async setup() {
    pool = new pg.Pool({ connectionString: process.env['SCRIBE_PG_URL'] })
    await loadBooks(pool, { vector: true, table: 'scribe_books_provider' })
  },
  make() {
    const search = postgresSearch({
      pool: { query: (text, params) => (pool as pg.Pool).query(text, params) },
      indexes: {
        books: { table: 'scribe_books_provider', strategy: 'hybrid', schema: BOOKS_SCHEMA },
      },
    })
    const app = conformanceServer({ search: { books: { provider: search, schema: BOOKS_SCHEMA } } })
    return postgres({
      url: 'http://in-process/scribe',
      fetch: (input, init) => app.fetch(new Request(input, init)),
      supports: features,
    })
  },
  async teardown() {
    await pool?.end()
  },
} satisfies ProviderEntry
