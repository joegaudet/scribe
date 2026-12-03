// Loads the `books` index of the conformance app into Postgres. The table has one column for
// each field of `BOOKS_SCHEMA`. `vector: true` adds the pgvector column `embedding`. `table`
// gives another table name, so two suites that run at the same time do not share a table.
import { BOOKS } from '../../../conformance/src/index.ts'
import type { Queryable } from '../../src/index.ts'

/**
 * Two suites can create the same extension at the same time. Then `IF NOT EXISTS` can still
 * fail with a unique violation (23505), and the extension exists: that is not an error.
 */
async function extension(db: Queryable, name: string) {
  try {
    await db.query(`CREATE EXTENSION IF NOT EXISTS ${name}`)
  } catch (caught) {
    if ((caught as { code?: string }).code !== '23505') throw caught
  }
}

export async function loadBooks(db: Queryable, options: { vector?: boolean; table?: string } = {}) {
  const table = options.table ?? 'books'
  if (options.vector) await extension(db, 'vector')
  await extension(db, 'pg_trgm')
  await db.query(`DROP TABLE IF EXISTS ${table}`)
  await db.query(`CREATE TABLE ${table} (
    id text PRIMARY KEY,
    title text NOT NULL,
    author text NOT NULL,
    genre text NOT NULL,
    year integer NOT NULL,
    pages integer NOT NULL,
    owner text
    ${options.vector ? ', embedding vector(64)' : ''}
  )`)
  for (const book of BOOKS)
    await db.query(
      `INSERT INTO ${table} (id, title, author, genre, year, pages${options.vector ? ', embedding' : ''})
       VALUES ($1, $2, $3, $4, $5, $6${options.vector ? ', $7::vector' : ''})`,
      [
        book.id,
        book.title,
        book.author,
        book.genre,
        book.year,
        book.pages,
        ...(options.vector ? [JSON.stringify(book.embedding)] : []),
      ],
    )
}
