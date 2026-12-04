// The search suite on fixtures that `pnpm conformance` recorded from Meilisearch in Docker.
import { readFileSync } from 'node:fs'
import { describe, it } from 'vitest'
import { searchCases } from '../../conformance/src/index.ts'
import { replay, type Exchange } from '../../conformance/suite/providers.d/typesense.ts'
import { meilisearch } from '../src/index.ts'

const exchanges = JSON.parse(
  readFileSync(new URL('fixtures/meilisearch.json', import.meta.url), 'utf8'),
) as Exchange[]
const provider = meilisearch({
  baseUrl: 'http://localhost:17700',
  apiKey: 'scribe-test-master-key',
  fetch: replay(exchanges),
})

describe('the search suite on recorded Meilisearch fixtures', () => {
  for (const testCase of searchCases())
    if (testCase.requires.every(feature => provider.supports.includes(feature)))
      it(testCase.name, () => testCase.run(provider))
})
