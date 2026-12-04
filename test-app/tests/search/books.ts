// The books of the search stories and the render tests: the data set of the search suite,
// without the vectors. It is in tests/, because ESLint lets only a test file import
// @scribe-ts/test-support.
import { defineIndex } from '@scribe-ts/core'
import { FakeSearchProvider, type FakeSearchOptions } from '@scribe-ts/test-support'

export interface Book {
  id: string
  title: string
  author: string
  genre: string
  year: number
}

export const BOOKS: Book[] = [
  { id: '1', title: 'Dune', author: 'Frank Herbert', genre: 'science-fiction', year: 1965 },
  { id: '2', title: 'Foundation', author: 'Isaac Asimov', genre: 'science-fiction', year: 1951 },
  { id: '3', title: 'Neuromancer', author: 'William Gibson', genre: 'science-fiction', year: 1984 },
  {
    id: '4',
    title: 'The Left Hand of Darkness',
    author: 'Ursula K. Le Guin',
    genre: 'science-fiction',
    year: 1969,
  },
  {
    id: '5',
    title: 'The Time Machine',
    author: 'H. G. Wells',
    genre: 'science-fiction',
    year: 1895,
  },
  {
    id: '6',
    title: 'The War of the Worlds',
    author: 'H. G. Wells',
    genre: 'science-fiction',
    year: 1898,
  },
  { id: '7', title: 'Frankenstein', author: 'Mary Shelley', genre: 'classic', year: 1818 },
  { id: '8', title: 'Pride and Prejudice', author: 'Jane Austen', genre: 'classic', year: 1813 },
  { id: '9', title: 'Moby Dick', author: 'Herman Melville', genre: 'classic', year: 1851 },
  { id: '10', title: 'Middlemarch', author: 'George Eliot', genre: 'classic', year: 1871 },
  {
    id: '11',
    title: 'Great Expectations',
    author: 'Charles Dickens',
    genre: 'classic',
    year: 1861,
  },
  {
    id: '12',
    title: 'A Tale of Two Cities',
    author: 'Charles Dickens',
    genre: 'classic',
    year: 1859,
  },
  {
    id: '13',
    title: 'The Hound of the Baskervilles',
    author: 'Arthur Conan Doyle',
    genre: 'mystery',
    year: 1902,
  },
  { id: '14', title: 'The Moonstone', author: 'Wilkie Collins', genre: 'mystery', year: 1868 },
  {
    id: '15',
    title: 'The Murder of Roger Ackroyd',
    author: 'Agatha Christie',
    genre: 'mystery',
    year: 1926,
  },
  {
    id: '16',
    title: 'The Maltese Falcon',
    author: 'Dashiell Hammett',
    genre: 'mystery',
    year: 1930,
  },
  { id: '17', title: 'The Woman in White', author: 'Wilkie Collins', genre: 'mystery', year: 1859 },
  { id: '18', title: 'The Hobbit', author: 'J. R. R. Tolkien', genre: 'fantasy', year: 1937 },
  {
    id: '19',
    title: 'A Wizard of Earthsea',
    author: 'Ursula K. Le Guin',
    genre: 'fantasy',
    year: 1968,
  },
  { id: '20', title: 'The Last Unicorn', author: 'Peter S. Beagle', genre: 'fantasy', year: 1968 },
  { id: '21', title: 'Alice in Wonderland', author: 'Lewis Carroll', genre: 'fantasy', year: 1865 },
  {
    id: '22',
    title: 'The Wonderful Wizard of Oz',
    author: 'L. Frank Baum',
    genre: 'fantasy',
    year: 1900,
  },
  {
    id: '23',
    title: 'Treasure Island',
    author: 'Robert Louis Stevenson',
    genre: 'classic',
    year: 1883,
  },
  { id: '24', title: 'Dracula', author: 'Bram Stoker', genre: 'classic', year: 1897 },
]

export const books = defineIndex<Book>()({
  name: 'books',
  searchable: ['title', 'author'],
  facets: ['genre'],
  sortable: ['year'],
})

/** A fake provider with the books. */
export const fakeBooks = (options: FakeSearchOptions = {}) =>
  new FakeSearchProvider({ books: { schema: books, docs: BOOKS } }, options)
