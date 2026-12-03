// The search suite on fixtures that follow the documented Algolia schema. They are not recorded
// from the engine: Algolia has no Docker image (ADR 0005). The answers come from BOOKS, in the
// response shape of these pages:
// https://www.algolia.com/doc/rest-api/search/search-single-index (hits, _highlightResult, nbHits)
// https://www.algolia.com/doc/rest-api/search/search (multi-search `results`)
// https://www.algolia.com/doc/api-reference/api-parameters/typoTolerance/ (typo on and off)
// The 404 body has the documented `message` of an Algolia error.
import { readFileSync } from 'node:fs'
import { describe, it } from 'vitest'
import { searchCases } from '../../conformance/src/index.ts'
import { replay, type Exchange } from '../../conformance/suite/providers.d/typesense.ts'
import { algolia } from '../src/index.ts'

const exchanges = JSON.parse(
  readFileSync(new URL('fixtures/algolia.json', import.meta.url), 'utf8'),
) as Exchange[]
const provider = algolia({
  appId: 'SCRIBE',
  apiKey: 'search-key',
  fetch: replay(exchanges),
  replicas: { books: { 'year:asc': 'books_year_asc' } },
})

describe('the search suite on Algolia fixtures', () => {
  for (const testCase of searchCases())
    if (testCase.requires.every(feature => provider.supports.includes(feature)))
      it(testCase.name, () => testCase.run(provider))
})
