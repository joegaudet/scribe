// The Postgres indexer: a stored tsvector column with a GIN index, which `fts` then uses.
import { PGlite } from '@electric-sql/pglite'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { beforeAll, describe, expect, it } from 'vitest'
import { BOOKS_SCHEMA, searchCases } from '../../conformance/src/index.ts'
import { postgresSearch, tsvectorColumnSql, type Queryable } from '../src/index.ts'
import { loadBooks } from './conformance/books.ts'

const db = new PGlite({ extensions: { pg_trgm } })
const pool: Queryable = { query: (text, params) => db.query(text, params as unknown[]) }
const { vector: _vector, ...schema } = BOOKS_SCHEMA
const sql = tsvectorColumnSql({ table: 'books_tsv', fields: ['title', 'author'] })
const provider = postgresSearch({
  pool,
  indexes: { books: { table: 'books_tsv', strategy: 'fts', schema, tsvector: 'search' } },
})

beforeAll(async () => {
  await loadBooks(pool, { table: 'books_tsv' })
  await db.exec(sql)
}, 60_000)

describe('tsvectorColumnSql', () => {
  it('adds a generated column and its GIN index', async () => {
    expect(sql).toContain('GENERATED ALWAYS AS')
    const { rows } = await db.query<{ indexname: string }>(
      "SELECT indexname FROM pg_indexes WHERE tablename = 'books_tsv' ORDER BY 1",
    )
    expect(rows.map(r => r.indexname)).toEqual(['books_tsv_pkey', 'books_tsv_search_idx'])
  })

  it('keeps the column up to date on each write, with no trigger', async () => {
    await db.query("UPDATE books_tsv SET title = 'Dune Messiah' WHERE id = '1'")
    const { rows } = await db.query<{ hit: boolean }>(
      "SELECT search @@ to_tsquery('simple', 'messiah') AS hit FROM books_tsv WHERE id = '1'",
    )
    expect(rows[0]?.hit).toBe(true)
    await db.query("UPDATE books_tsv SET title = 'Dune' WHERE id = '1'")
  })

  it('refuses a name that is not a plain identifier', () => {
    expect(() => tsvectorColumnSql({ table: 'books; DROP TABLE x', fields: ['title'] })).toThrow()
  })
})

describe('fts on the tsvector column', () => {
  for (const testCase of searchCases())
    if (testCase.requires.every(feature => provider.supports.includes(feature)))
      it(testCase.name, () => testCase.run(provider))
})
