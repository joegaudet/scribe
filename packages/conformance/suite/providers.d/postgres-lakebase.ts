import pg from 'pg'
import { postgresSearch, tsvectorColumnSql } from '../../../server/src/index.ts'
import { loadBooks } from '../../../server/tests/conformance/books.ts'
import { BOOKS_SCHEMA, type ProviderEntry } from '../../src/index.ts'

// The `bm25-lakebase` strategy of `postgresSearch()` (ADR 0003) on Neon. It is an opt-in live
// test: only Neon has `lakebase_text` (https://neon.com/docs/extensions/lakebase-text).
// SCRIBE_LAKEBASE_URL is the connection string of a Neon branch with Lakebase Search on.
let pool: pg.Pool | undefined
const { vector: _vector, ...schema } = BOOKS_SCHEMA
const TABLE = 'scribe_books_lakebase'

export default {
  name: 'postgres (bm25-lakebase, Neon)',
  requires: ['SCRIBE_LAKEBASE_URL'],
  async setup() {
    pool = new pg.Pool({ connectionString: process.env['SCRIBE_LAKEBASE_URL'] })
    await pool.query('CREATE EXTENSION IF NOT EXISTS lakebase_text')
    await loadBooks(pool, { table: TABLE })
    await pool.query(tsvectorColumnSql({ table: TABLE, fields: ['title', 'author'] }))
    await pool.query(`CREATE INDEX ${TABLE}_bm25 ON ${TABLE} USING lakebase_bm25 (search)`)
  },
  make: () =>
    postgresSearch({
      pool: { query: (text, params) => (pool as pg.Pool).query(text, params) },
      indexes: {
        books: {
          table: TABLE,
          strategy: 'bm25-lakebase',
          schema,
          tsvector: 'search',
          bm25Index: `${TABLE}_bm25`,
        },
      },
    }),
  async teardown() {
    await pool?.query(`DROP TABLE IF EXISTS ${TABLE}`)
    await pool?.end()
  },
} satisfies ProviderEntry
