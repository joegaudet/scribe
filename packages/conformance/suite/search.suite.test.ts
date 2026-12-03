// `pnpm conformance`: each case of the search suite against each provider. The fake provider
// runs here. Each adapter milestone adds its provider: a fixture provider in its own unit
// tests, and the real engine here when its URL is set (ADR 0005).
import { describe, it } from 'vitest'
import type { SearchProvider } from '@scribe-ts/core'
import { FakeSearchProvider } from '@scribe-ts/test-support'
import { BOOKS, BOOKS_SCHEMA, searchCases } from '../src/index.ts'

const providers: [string, () => SearchProvider][] = [
  ['fake', () => new FakeSearchProvider({ books: { schema: BOOKS_SCHEMA, docs: BOOKS } })],
]

for (const [name, make] of providers) {
  describe(`search suite: ${name}`, () => {
    const provider = make()
    for (const testCase of searchCases()) {
      const missing = testCase.requires.filter(feature => !provider.supports.includes(feature))
      // A case for a feature that the provider does not have is not a test of that provider.
      if (missing.length === 0) it(testCase.name, () => testCase.run(provider))
    }
  })
}
