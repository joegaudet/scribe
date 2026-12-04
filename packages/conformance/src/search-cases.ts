import { SearchError, type Feature, type SearchProvider, type SearchResult } from '@scribe-ts/core'
import { BOOKS, type Book } from './books'
import { embedText } from './embed'
import { ConformanceError, ensure, ensureEqual } from './check'

/**
 * One case of the search suite. The runner gives a provider whose index `books` has `BOOKS`
 * (and the schema `BOOKS_SCHEMA`). A case runs only when the provider supports each of its
 * `requires` features. A case that sends typed words, or that browses with an empty query,
 * needs `text`. So a vector-only provider (Pinecone) runs only the vector cases.
 *
 * Engines rank in different ways. A case checks the order of hits only where each engine must
 * agree: the first hit of an exact title, an explicit sort, and the set of filtered hits.
 */
export interface SearchCase {
  name: string
  requires: Feature[]
  run(provider: SearchProvider): Promise<void>
}

const ids = (result: SearchResult) => result.hits.map(hit => hit.id)
const sorted = (values: string[]) => [...values].sort((a, b) => Number(a) - Number(b))
const where = (test: (book: Book) => boolean) => sorted(BOOKS.filter(test).map(book => book.id))
const all = { perPage: 100 }

export function searchCases(): SearchCase[] {
  return [
    {
      name: 'finds a book by its exact title, first',
      requires: ['text'],
      async run(provider) {
        const result = await provider.search<Book>('books', { q: 'Neuromancer' })
        ensureEqual(result.hits[0]?.id, '3', 'the first hit')
        ensureEqual(result.hits[0]?.document.title, 'Neuromancer', 'the document of the first hit')
      },
    },
    {
      name: 'finds a book by a word of the author',
      requires: ['text'],
      async run(provider) {
        const result = await provider.search('books', { q: 'Dickens', ...all })
        ensureEqual(sorted(ids(result)), ['11', '12'], 'the hits for "Dickens"')
      },
    },
    {
      name: 'matches the prefix of the last word, as the user types',
      requires: ['text'],
      async run(provider) {
        const result = await provider.search('books', { q: 'Founda' })
        ensure(ids(result).includes('2'), '"Founda" finds Foundation')
      },
    },
    {
      name: 'gives all documents for an empty query, with an exact total',
      requires: ['text'],
      async run(provider) {
        const result = await provider.search('books', { q: '', ...all })
        ensureEqual(result.total, BOOKS.length, 'the total')
        ensureEqual(sorted(ids(result)), sorted(BOOKS.map(b => b.id)), 'the hits')
      },
    },
    {
      name: 'gives no hits, not an error, for a word that no document has',
      requires: ['text'],
      async run(provider) {
        const result = await provider.search('books', { q: 'xylophonequartz' })
        ensureEqual(result.hits.length, 0, 'the hits')
        ensureEqual(result.total, 0, 'the total')
      },
    },
    {
      name: 'allows a typo when typo tolerance is on',
      requires: ['text', 'typo'],
      async run(provider) {
        const result = await provider.search('books', { q: 'Frankenstain', typo: true })
        ensure(ids(result).includes('7'), '"Frankenstain" finds Frankenstein')
      },
    },
    {
      name: 'finds nothing for a typo when typo tolerance is off',
      requires: ['text', 'typo'],
      async run(provider) {
        const result = await provider.search('books', { q: 'Frankenstain', typo: false })
        ensure(!ids(result).includes('7'), '"Frankenstain" does not find Frankenstein')
      },
    },
    {
      name: 'filters with eq',
      requires: ['text', 'filters'],
      async run(provider) {
        const result = await provider.search('books', {
          q: '',
          filter: { field: 'genre', op: 'eq', value: 'mystery' },
          ...all,
        })
        ensureEqual(
          sorted(ids(result)),
          where(b => b.genre === 'mystery'),
          'the mysteries',
        )
      },
    },
    {
      name: 'filters with in, a range, and, or and not',
      requires: ['text', 'filters'],
      async run(provider) {
        const inResult = await provider.search('books', {
          q: '',
          filter: { field: 'genre', op: 'in', value: ['fantasy', 'mystery'] },
          ...all,
        })
        ensureEqual(
          sorted(ids(inResult)),
          where(b => b.genre === 'fantasy' || b.genre === 'mystery'),
          'genre in',
        )
        const range = await provider.search('books', {
          q: '',
          filter: {
            and: [
              { field: 'year', op: 'gte', value: 1900 },
              { field: 'year', op: 'lt', value: 1950 },
            ],
          },
          ...all,
        })
        ensureEqual(
          sorted(ids(range)),
          where(b => b.year >= 1900 && b.year < 1950),
          '1900 ≤ year < 1950',
        )
        const or = await provider.search('books', {
          q: '',
          filter: {
            or: [
              { field: 'author', op: 'eq', value: 'H. G. Wells' },
              { field: 'pages', op: 'gt', value: 700 },
            ],
          },
          ...all,
        })
        ensureEqual(
          sorted(ids(or)),
          where(b => b.author === 'H. G. Wells' || b.pages > 700),
          'Wells or long',
        )
        const not = await provider.search('books', {
          q: '',
          filter: {
            and: [
              { field: 'genre', op: 'eq', value: 'classic' },
              { not: { field: 'author', op: 'eq', value: 'Charles Dickens' } },
            ],
          },
          ...all,
        })
        ensureEqual(
          sorted(ids(not)),
          where(b => b.genre === 'classic' && b.author !== 'Charles Dickens'),
          'classics, not Dickens',
        )
      },
    },
    {
      name: 'counts facet values over the filtered set',
      requires: ['text', 'facets', 'filters'],
      async run(provider) {
        const result = await provider.search('books', {
          q: '',
          facets: ['genre'],
          filter: { field: 'year', op: 'lt', value: 1900 },
          perPage: 1,
        })
        const counts: Record<string, number> = {}
        for (const book of BOOKS.filter(b => b.year < 1900))
          counts[book.genre] = (counts[book.genre] ?? 0) + 1
        ensureEqual(
          Object.fromEntries((result.facets['genre'] ?? []).map(v => [v.value, v.count])),
          counts,
          'the genre counts before 1900',
        )
      },
    },
    {
      name: 'sorts by a field, both directions',
      requires: ['text', 'sort', 'filters'],
      async run(provider) {
        const filter = { field: 'genre', op: 'eq', value: 'fantasy' } as const
        const up = await provider.search('books', {
          q: '',
          filter,
          sort: [{ field: 'pages', direction: 'asc' }],
          ...all,
        })
        const expected = BOOKS.filter(b => b.genre === 'fantasy')
          .sort((a, b) => a.pages - b.pages)
          .map(b => b.id)
        ensureEqual(ids(up), expected, 'fantasy by pages, ascending')
        const down = await provider.search('books', {
          q: '',
          filter,
          sort: [{ field: 'pages', direction: 'desc' }],
          ...all,
        })
        ensureEqual(ids(down), [...expected].reverse(), 'fantasy by pages, descending')
      },
    },
    {
      name: 'gives pages of hits, with the page, the page size and the total',
      requires: ['text', 'sort'],
      async run(provider) {
        const byYear = [...BOOKS].sort((a, b) => a.year - b.year).map(b => b.id)
        const page2 = await provider.search('books', {
          q: '',
          sort: [{ field: 'year', direction: 'asc' }],
          page: 2,
          perPage: 5,
        })
        ensureEqual(ids(page2), byYear.slice(5, 10), 'page 2 of 5 by year')
        ensureEqual(
          [page2.page, page2.perPage, page2.total],
          [2, 5, BOOKS.length],
          'page, perPage, total',
        )
      },
    },
    {
      name: 'highlights the matched words of a field',
      requires: ['text', 'highlight'],
      async run(provider) {
        const result = await provider.search<Book>('books', { q: 'Earthsea', highlight: ['title'] })
        const hit = result.hits.find(h => h.id === '19')
        ensure(hit, 'Earthsea is a hit')
        const parts = hit.highlights.title ?? []
        ensureEqual(
          parts.map(p => p.text).join(''),
          'A Wizard of Earthsea',
          'the parts give the whole title',
        )
        ensure(
          parts.some(p => p.match && /^earthsea$/i.test(p.text.trim())),
          'the part "Earthsea" is a match',
        )
        ensure(
          parts.every(p => !p.match || /earthsea/i.test(p.text)),
          'no other part is a match',
        )
      },
    },
    {
      name: 'gives the results of a multi-search in the order of the requests',
      requires: ['text'],
      async run(provider) {
        const [first, second] = await provider.multiSearch([
          { index: 'books', query: { q: 'Dracula' } },
          { index: 'books', query: { q: 'Hobbit' } },
        ])
        ensureEqual(
          [first?.hits[0]?.id, second?.hits[0]?.id],
          ['24', '18'],
          'the first hit of each result',
        )
      },
    },
    {
      name: 'finds the nearest book to a vector, first',
      requires: ['vector'],
      async run(provider) {
        const vector = embedText('Neuromancer William Gibson')
        const result = await provider.search<Book>('books', { q: '', semantic: { vector } })
        ensureEqual(result.hits[0]?.id, '3', 'the nearest book')
        ensure(
          result.hits.every(hit => hit.raw !== undefined),
          'each hit.raw is set',
        )
      },
    },
    {
      name: 'filters the hits of a vector search',
      requires: ['vector', 'filters'],
      async run(provider) {
        const vector = embedText('A Wizard of Earthsea Ursula K. Le Guin')
        const result = await provider.search<Book>('books', {
          q: '',
          semantic: { vector },
          filter: { field: 'genre', op: 'eq', value: 'fantasy' },
          perPage: 3,
        })
        ensureEqual(result.hits[0]?.id, '19', 'the nearest fantasy book')
        ensure(result.hits.length <= 3, 'at most perPage hits')
        ensure(
          result.hits.every(hit => hit.document.genre === 'fantasy'),
          'each hit is fantasy',
        )
      },
    },
    {
      name: 'throws a not-found SearchError for an index that does not exist',
      requires: [],
      async run(provider) {
        try {
          await provider.search('no-such-index', { q: 'x' })
        } catch (caught) {
          ensure(caught instanceof SearchError, `a SearchError, not ${String(caught)}`)
          ensureEqual(caught.kind, 'not-found', 'the error kind')
          ensureEqual(caught.provider, provider.name, 'the error provider')
          return
        }
        throw new ConformanceError('the search did not throw')
      },
    },
    {
      name: 'keeps the raw answer of the engine',
      requires: ['text'],
      async run(provider) {
        const result = await provider.search('books', { q: 'Dune' })
        ensure(result.raw !== undefined, 'result.raw is set')
        ensure(
          result.hits.every(hit => hit.raw !== undefined),
          'each hit.raw is set',
        )
      },
    },
  ]
}
