import pg from 'pg'
import { postgresSearch } from '../../../server/src/index.ts'
import { loadBooks } from '../../../server/tests/conformance/books.ts'
import { BOOKS_SCHEMA, type ProviderEntry } from '../../src/index.ts'

// The `bm25-paradedb` strategy of `postgresSearch()` (ADR 0003) on a ParadeDB database, for
// example: docker run -p 55434:5432 -e POSTGRES_PASSWORD=scribe paradedb/paradedb, then
// SCRIBE_PARADEDB_URL=postgres://postgres:scribe@127.0.0.1:55434/postgres.
let pool: pg.Pool | undefined
const { vector: _vector, ...schema } = BOOKS_SCHEMA

export default {
  name: 'postgres (bm25-paradedb)',
  requires: ['SCRIBE_PARADEDB_URL'],
  async setup() {
    pool = new pg.Pool({ connectionString: process.env['SCRIBE_PARADEDB_URL'] })
    // pg_search needs pgvector in the ParadeDB image.
    await pool.query('CREATE EXTENSION IF NOT EXISTS vector')
    await pool.query('CREATE EXTENSION IF NOT EXISTS pg_search')
    await loadBooks(pool, { table: 'scribe_books_bm25' })
    // https://www.paradedb.com/docs/reference/indexing/create-index
    await pool.query('CREATE INDEX ON scribe_books_bm25 USING paradedb (id, title, author)')
  },
  make: () =>
    postgresSearch({
      pool: { query: (text, params) => (pool as pg.Pool).query(text, params) },
      indexes: { books: { table: 'scribe_books_bm25', strategy: 'bm25-paradedb', schema } },
    }),
  async teardown() {
    await pool?.end()
  },
} satisfies ProviderEntry
