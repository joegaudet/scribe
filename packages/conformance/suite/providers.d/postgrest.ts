import pg from 'pg'
import { SEARCH_MIGRATION, postgrest } from '../../../postgrest/src/index.ts'
import { loadBooks } from '../../../server/tests/conformance/books.ts'
import type { ProviderEntry } from '../../src/index.ts'

// The `postgrest` adapter on a real PostgREST, with the shipped `scribe_search` function.
// SCRIBE_PG_URL is the database of PostgREST, and SCRIBE_POSTGREST_URL is PostgREST, for
// example: docker run -p 55435:3000 -e PGRST_DB_URI=<SCRIBE_PG_URL as Docker sees it>
// -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=postgres postgrest/postgrest
let pool: pg.Pool | undefined
const TABLE = 'scribe_books_postgrest'
const url = () => process.env['SCRIBE_POSTGREST_URL'] ?? ''

export default {
  name: 'postgrest (scribe_search)',
  requires: ['SCRIBE_POSTGREST_URL', 'SCRIBE_PG_URL'],
  async setup() {
    pool = new pg.Pool({ connectionString: process.env['SCRIBE_PG_URL'] })
    await loadBooks(pool, { table: TABLE })
    await pool.query(SEARCH_MIGRATION)
    await pool.query(
      `INSERT INTO scribe_search_indexes (name, table_name, searchable, facets, sortable)
       VALUES ('books', $1, '{title,author}', '{genre,author}', '{year,pages}')
       ON CONFLICT (name) DO UPDATE SET table_name = EXCLUDED.table_name`,
      [TABLE],
    )
    // PostgREST caches the schema: https://docs.postgrest.org/en/stable/references/schema_cache.html
    await pool.query("NOTIFY pgrst, 'reload schema'")
    for (let i = 0; i < 40; i++) {
      const response = await fetch(`${url()}/rpc/scribe_search`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ request: { index: 'books', query: { q: '' } } }),
      })
      if (response.ok) return
      await new Promise(resolve => setTimeout(resolve, 250))
    }
    throw new Error('PostgREST does not find scribe_search')
  },
  make: () => postgrest({ url: url() }),
  async teardown() {
    await pool?.end()
  },
} satisfies ProviderEntry
