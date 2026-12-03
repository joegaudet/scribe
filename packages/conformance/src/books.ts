import type { Doc } from '@scribe-ts/core'
import { embedText } from './embed'

/** A document of the search suite: a book. All titles are in the public domain or well known. */
export interface Book extends Doc {
  id: string
  title: string
  author: string
  genre: 'science-fiction' | 'fantasy' | 'mystery' | 'classic'
  year: number
  pages: number
  /** `embedText(title + ' ' + author)`: 64 numbers, L2-normalized. */
  embedding: number[]
}

/** The rows of `BOOKS`, without the vectors. */
const ROWS: Omit<Book, 'embedding'>[] = [
  {
    id: '1',
    title: 'Dune',
    author: 'Frank Herbert',
    genre: 'science-fiction',
    year: 1965,
    pages: 412,
  },
  {
    id: '2',
    title: 'Foundation',
    author: 'Isaac Asimov',
    genre: 'science-fiction',
    year: 1951,
    pages: 255,
  },
  {
    id: '3',
    title: 'Neuromancer',
    author: 'William Gibson',
    genre: 'science-fiction',
    year: 1984,
    pages: 271,
  },
  {
    id: '4',
    title: 'The Left Hand of Darkness',
    author: 'Ursula K. Le Guin',
    genre: 'science-fiction',
    year: 1969,
    pages: 304,
  },
  {
    id: '5',
    title: 'The Time Machine',
    author: 'H. G. Wells',
    genre: 'science-fiction',
    year: 1895,
    pages: 118,
  },
  {
    id: '6',
    title: 'The War of the Worlds',
    author: 'H. G. Wells',
    genre: 'science-fiction',
    year: 1898,
    pages: 192,
  },
  {
    id: '7',
    title: 'Frankenstein',
    author: 'Mary Shelley',
    genre: 'classic',
    year: 1818,
    pages: 280,
  },
  {
    id: '8',
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    genre: 'classic',
    year: 1813,
    pages: 432,
  },
  {
    id: '9',
    title: 'Moby Dick',
    author: 'Herman Melville',
    genre: 'classic',
    year: 1851,
    pages: 635,
  },
  {
    id: '10',
    title: 'Middlemarch',
    author: 'George Eliot',
    genre: 'classic',
    year: 1871,
    pages: 880,
  },
  {
    id: '11',
    title: 'Great Expectations',
    author: 'Charles Dickens',
    genre: 'classic',
    year: 1861,
    pages: 505,
  },
  {
    id: '12',
    title: 'A Tale of Two Cities',
    author: 'Charles Dickens',
    genre: 'classic',
    year: 1859,
    pages: 489,
  },
  {
    id: '13',
    title: 'The Hound of the Baskervilles',
    author: 'Arthur Conan Doyle',
    genre: 'mystery',
    year: 1902,
    pages: 256,
  },
  {
    id: '14',
    title: 'The Moonstone',
    author: 'Wilkie Collins',
    genre: 'mystery',
    year: 1868,
    pages: 528,
  },
  {
    id: '15',
    title: 'The Murder of Roger Ackroyd',
    author: 'Agatha Christie',
    genre: 'mystery',
    year: 1926,
    pages: 312,
  },
  {
    id: '16',
    title: 'The Maltese Falcon',
    author: 'Dashiell Hammett',
    genre: 'mystery',
    year: 1930,
    pages: 217,
  },
  {
    id: '17',
    title: 'The Woman in White',
    author: 'Wilkie Collins',
    genre: 'mystery',
    year: 1859,
    pages: 720,
  },
  {
    id: '18',
    title: 'The Hobbit',
    author: 'J. R. R. Tolkien',
    genre: 'fantasy',
    year: 1937,
    pages: 310,
  },
  {
    id: '19',
    title: 'A Wizard of Earthsea',
    author: 'Ursula K. Le Guin',
    genre: 'fantasy',
    year: 1968,
    pages: 183,
  },
  {
    id: '20',
    title: 'The Last Unicorn',
    author: 'Peter S. Beagle',
    genre: 'fantasy',
    year: 1968,
    pages: 248,
  },
  {
    id: '21',
    title: 'Alice in Wonderland',
    author: 'Lewis Carroll',
    genre: 'fantasy',
    year: 1865,
    pages: 96,
  },
  {
    id: '22',
    title: 'The Wonderful Wizard of Oz',
    author: 'L. Frank Baum',
    genre: 'fantasy',
    year: 1900,
    pages: 154,
  },
  {
    id: '23',
    title: 'Treasure Island',
    author: 'Robert Louis Stevenson',
    genre: 'classic',
    year: 1883,
    pages: 292,
  },
  { id: '24', title: 'Dracula', author: 'Bram Stoker', genre: 'classic', year: 1897, pages: 418 },
]

/** The data set of the search suite. Each adapter loads it into the index `books`. */
export const BOOKS: Book[] = ROWS.map(row => ({
  ...row,
  embedding: embedText(`${row.title} ${row.author}`),
}))

/** The searchable fields, in order of weight; the facet and sort fields of the `books` index. */
export const BOOKS_SCHEMA = {
  name: 'books',
  searchable: ['title', 'author'] as const,
  facets: ['genre', 'author'] as const,
  sortable: ['year', 'pages'] as const,
  vector: 'embedding' as const,
}
