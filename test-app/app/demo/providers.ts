// The search providers of the demo. Each one searches the same 212 books. Only the provider
// changes: the `<Search>` component and the palette stay the same (ADR 0001).
import { tracked } from '@glimmer/tracking'
import { defineIndex, type SearchProvider, type SearchQuery } from '@scribe-ts/core'
import { local } from '@scribe-ts/local'
import { postgres } from '@scribe-ts/postgres'
import { postgrest } from '@scribe-ts/postgrest'
import BOOKS from './books.json'
import { DATA_API_URL, FUNCTION_URL } from './config.ts'
import { embed } from './embed.ts'

export interface Book {
  id: string
  title: string
  author: string
  genre: string
  born: number | null
  downloads: number
  summary: string
}

const fields = {
  searchable: ['title', 'author', 'summary'],
  facets: ['genre'],
  sortable: ['downloads'],
} as const
export const hybridIndex = defineIndex<Book>()({ name: 'books', ...fields })
export const ftsIndex = defineIndex<Book>()({ name: 'books-fts', ...fields })

/** A random visitor number, kept in the browser. It is the scope of the visitor's undo list. */
export const visitor = (() => {
  try {
    const saved = localStorage.getItem('scribe-demo-visitor')
    if (saved && /^\d{1,12}$/.test(saved)) return saved
    const next = String(Math.floor(Math.random() * 1e11))
    localStorage.setItem('scribe-demo-visitor', next)
    return next
  } catch {
    return String(Math.floor(Math.random() * 1e11))
  }
})()

export const demoHeaders = () => ({ 'x-demo-visitor': visitor })

/** The semantic switch: when it is on, the query also carries the vector of the typed text. */
export class Semantic {
  @tracked on = false
  @tracked loading = false
}
export const semantic = new Semantic()

function withSemantic(provider: SearchProvider): SearchProvider {
  const search = async (index: string, query: SearchQuery) => {
    if (!semantic.on || !query.q.trim()) return provider.search(index, query)
    semantic.loading = true
    try {
      return await provider.search(index, { ...query, semantic: { vector: await embed(query.q) } })
    } finally {
      semantic.loading = false
    }
  }
  return {
    name: provider.name,
    supports: provider.supports,
    search: search as SearchProvider['search'],
    multiSearch: requests => Promise.all(requests.map(r => search(r.index, r.query))),
  }
}

/** A short anonymous token of the Function for the Data API (demo/neon/src/token.ts). */
let token: { token: string; expiresAt: string } | undefined
async function dataApiFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  if (!token || Date.parse(token.expiresAt) - Date.now() < 30_000)
    token = (await (await fetch(`${FUNCTION_URL}/demo/data-api-token`)).json()) as typeof token
  const headers = new Headers(init.headers)
  headers.set('authorization', `Bearer ${token?.token ?? ''}`)
  return fetch(input, { ...init, headers })
}

const text = ['text', 'facets', 'highlight', 'typo', 'sort', 'filters'] as const

export interface DemoProvider {
  id: string
  label: string
  detail: string
  provider: SearchProvider
  index: typeof hybridIndex
  semantic: boolean
}

export const PROVIDERS: DemoProvider[] = [
  {
    id: 'hybrid',
    label: 'Postgres hybrid',
    detail: 'Neon BM25 and pgvector, mixed with reciprocal rank fusion, through @scribe-ts/server.',
    provider: withSemantic(
      postgres({
        url: `${FUNCTION_URL}/scribe`,
        headers: demoHeaders(),
        supports: [...text, 'vector', 'hybrid'],
      }),
    ),
    index: hybridIndex,
    semantic: true,
  },
  {
    id: 'fts',
    label: 'Postgres full text',
    detail: 'tsvector and pg_trgm typo matches, through @scribe-ts/server.',
    provider: postgres({ url: `${FUNCTION_URL}/scribe`, headers: demoHeaders() }),
    index: ftsIndex,
    semantic: false,
  },
  {
    id: 'postgrest',
    label: 'Neon Data API',
    detail: 'The scribe_search function through PostgREST, with no Scribe server.',
    provider: postgrest({ url: DATA_API_URL, fetch: dataApiFetch }),
    index: hybridIndex,
    semantic: false,
  },
  {
    id: 'local',
    label: 'In the browser',
    detail: 'Orama, with the 212 books in the page. No network.',
    provider: local({
      engine: 'orama',
      indexes: { books: { schema: hybridIndex, docs: BOOKS as Book[] } },
    }),
    index: hybridIndex,
    semantic: false,
  },
]
