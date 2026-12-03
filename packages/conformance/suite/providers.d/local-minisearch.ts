// shortcut: conformance has no dependency on @scribe-ts/local, so the tools typecheck cannot
// resolve the package name. Import the package name when the integration adds the dependency.
import { local } from '../../../local/src/index.ts'
import { BOOKS, BOOKS_SCHEMA, type ProviderEntry } from '../../src/index.ts'

/** The in-browser provider of `@scribe-ts/local` on MiniSearch. It needs no engine, so it always runs. */
export default {
  name: 'local (minisearch)',
  make: () =>
    local({ engine: 'minisearch', indexes: { books: { schema: BOOKS_SCHEMA, docs: BOOKS } } }),
} satisfies ProviderEntry
