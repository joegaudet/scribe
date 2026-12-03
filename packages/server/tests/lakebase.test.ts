// The SQL of `bm25-lakebase`. Only Neon has `lakebase_text`, so the live run is the opt-in
// provider entry `providers.d/postgres-lakebase.ts` (SCRIBE_LAKEBASE_URL).
import { describe, expect, it } from 'vitest'
import { BOOKS_SCHEMA } from '../../conformance/src/index.ts'
import { postgresSearch, type Queryable } from '../src/index.ts'

const { vector: _vector, ...schema } = BOOKS_SCHEMA

function recording() {
  const statements: { text: string; params: unknown[] }[] = []
  const pool: Queryable = {
    query: async (text, params = []) => {
      statements.push({ text, params })
      return { rows: text.includes('count(*) AS n') ? [{ n: 0 }] : [] }
    },
  }
  return { pool, statements }
}

describe('bm25-lakebase', () => {
  it('ranks by the BM25 score of the lakebase_bm25 index, best first', async () => {
    const { pool, statements } = recording()
    const provider = postgresSearch({
      pool,
      indexes: {
        books: {
          table: 'books',
          strategy: 'bm25-lakebase',
          schema,
          tsvector: 'search',
          bm25Index: 'books_search_bm25',
        },
      },
    })
    await provider.search('books', { q: 'wizard earthsea' })
    const hits = statements[0] as { text: string; params: unknown[] }
    // `<@>` gives a negative score: lower is better, so the score is its negation.
    expect(hits.text).toMatch(
      /-\(t\."search" <@> to_bm25query\(to_tsvector\(\$\d+::regconfig, \$\d+\), \$\d+\)\)/,
    )
    expect(hits.params).toContain('wizard earthsea')
    expect(hits.params).toContain('books_search_bm25')
    expect(hits.text).toMatch(/ORDER BY .* DESC, t\.id/)
  })

  it('needs the tsvector column and the index name', async () => {
    const { pool } = recording()
    const provider = postgresSearch({
      pool,
      indexes: { books: { table: 'books', strategy: 'bm25-lakebase', schema } },
    })
    await expect(provider.search('books', { q: 'dune' })).rejects.toThrow(/tsvector.*bm25Index/)
  })
})
