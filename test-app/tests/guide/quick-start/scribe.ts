// Copied from the guide page docs-app/app/templates/getting-started/quick-start.md so that the sample runs. Keep the two the same.
import { defineIndex, defineScribe } from '@scribe-ts/core'
import { local } from '@scribe-ts/local'

export interface Book {
  id: string
  title: string
  author: string
  genre: string
}

export const books = defineIndex<Book>()({
  name: 'books',
  searchable: ['title', 'author'],
  facets: ['genre'],
})

export const BOOKS: Book[] = [
  { id: '1', title: 'A Wizard of Earthsea', author: 'Ursula K. Le Guin', genre: 'fantasy' },
  { id: '2', title: 'Dune', author: 'Frank Herbert', genre: 'science-fiction' },
  { id: '3', title: 'Dracula', author: 'Bram Stoker', genre: 'horror' },
]

export const scribe = defineScribe({
  books: local({ engine: 'orama', indexes: { books: { schema: books, docs: BOOKS } } }),
})
