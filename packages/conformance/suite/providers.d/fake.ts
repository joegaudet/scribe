import { FakeSearchProvider } from '@scribe-ts/test-support'
import { BOOKS, BOOKS_SCHEMA, type ProviderEntry } from '../../src/index.ts'

/** The fake search provider of `@scribe-ts/test-support`. It always runs. */
export default {
  name: 'fake',
  make: () => new FakeSearchProvider({ books: { schema: BOOKS_SCHEMA, docs: BOOKS } }),
} satisfies ProviderEntry
