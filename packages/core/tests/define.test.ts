import { describe, expect, expectTypeOf, it } from 'vitest'
import { defineIndex, defineScribe, SearchError } from '../src/index.ts'
import type { Hit, SearchProvider } from '../src/index.ts'

interface Book {
  id: string
  title: string
  author: string
  genre: string
  year: number
}

const provider = (name: string): SearchProvider => ({
  name,
  supports: [],
  search: async () => {
    throw new Error('not used')
  },
  multiSearch: async () => [],
})

describe('defineIndex', () => {
  it('gives a frozen schema with defaults', () => {
    const books = defineIndex<Book>()({ name: 'books', searchable: ['title', 'author'] })
    expect(books).toEqual({
      name: 'books',
      searchable: ['title', 'author'],
      facets: [],
      sortable: [],
    })
    expect(Object.isFrozen(books)).toBe(true)
    expect(Object.isFrozen(books.searchable)).toBe(true)
  })

  it('keeps the facet names in the type', () => {
    const books = defineIndex<Book>()({
      name: 'books',
      searchable: ['title'],
      facets: ['genre', 'author'],
    })
    expectTypeOf(books.facets).toEqualTypeOf<readonly ('genre' | 'author')[]>()
    expect(books.facets).toEqual(['genre', 'author'])
  })

  it('keeps the vector field when it is given', () => {
    const docs = defineIndex<{ id: string; body: string; embedding: number[] }>()({
      name: 'docs',
      searchable: ['body'],
      vector: 'embedding',
    })
    expect(docs.vector).toBe('embedding')
  })
})

describe('defineScribe', () => {
  it('gives a frozen copy of the providers', () => {
    const books = provider('fake')
    const scribe = defineScribe({ books })
    expect(scribe.books).toBe(books)
    expect(Object.isFrozen(scribe)).toBe(true)
  })

  it('refuses a value that is not a provider, and names its key', () => {
    expect(() => defineScribe({ books: {} as SearchProvider })).toThrow(
      /"books" is not a search provider/,
    )
  })
})

describe('Hit', () => {
  it('types the highlights by the document fields', () => {
    expectTypeOf<Hit<Book>['highlights']>().toHaveProperty('title')
  })
})

describe('SearchError', () => {
  it.each([
    [401, 'auth'],
    [403, 'auth'],
    [404, 'not-found'],
    [400, 'bad-query'],
    [422, 'bad-query'],
    [429, 'rate-limit'],
    [500, 'engine'],
    [503, 'engine'],
  ] as const)('gives the kind of status %d: %s', (status, kind) => {
    expect(SearchError.kindOf(status)).toBe(kind)
  })

  it('keeps the provider, the status and the cause', () => {
    const cause = new Error('socket')
    const error = new SearchError('network', 'No answer', {
      provider: 'typesense',
      status: 0,
      cause,
    })
    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('SearchError')
    expect(error.provider).toBe('typesense')
    expect(error.cause).toBe(cause)
  })

  it('makes an unsupported error', () => {
    const error = SearchError.unsupported('algolia', 'vector')
    expect(error.kind).toBe('unsupported')
    expect(error.message).toBe('algolia does not support vector.')
  })
})
