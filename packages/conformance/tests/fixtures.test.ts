import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BOOKS, BOOKS_SCHEMA, DIMENSIONS, embedText } from '../src/index.ts'

const fixture = (name: string) =>
  JSON.parse(readFileSync(join(import.meta.dirname, '../fixtures', name), 'utf8')) as unknown

describe('fixtures/books.json', () => {
  it('has the data set and the schema of the suite, for the servers in other languages', () => {
    expect(fixture('books.json')).toEqual({ schema: BOOKS_SCHEMA, books: BOOKS })
  })
})

describe('embedText', () => {
  it('gives an L2-normalized vector of 64 numbers', () => {
    const vector = embedText('The Hobbit J. R. R. Tolkien')
    expect(vector).toHaveLength(DIMENSIONS)
    expect(Math.hypot(...vector)).toBeCloseTo(1, 5)
  })

  it('gives the same vector for the same words, in any case', () => {
    expect(embedText('Dune Frank Herbert')).toEqual(embedText('dune FRANK herbert'))
  })

  it('gives a zero vector for a text with no words', () => {
    expect(embedText(' -- ')).toEqual(Array.from({ length: DIMENSIONS }, () => 0))
  })
})
