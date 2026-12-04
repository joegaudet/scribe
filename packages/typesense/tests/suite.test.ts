// The search suite on fixtures that `pnpm conformance` recorded from Typesense in Docker.
import { readFileSync } from 'node:fs'
import { describe, it } from 'vitest'
import { searchCases } from '../../conformance/src/index.ts'
import { replay, type Exchange } from '../../conformance/suite/providers.d/typesense.ts'
import { typesense } from '../src/index.ts'

const exchanges = JSON.parse(
  readFileSync(new URL('fixtures/typesense.json', import.meta.url), 'utf8'),
) as Exchange[]
const provider = typesense({
  baseUrl: 'http://localhost:18108',
  apiKey: 'scribe-test-key',
  fetch: replay(exchanges),
  queryBy: { books: ['title', 'author'] },
})

describe('the search suite on recorded Typesense fixtures', () => {
  for (const testCase of searchCases())
    if (testCase.requires.every(feature => provider.supports.includes(feature)))
      it(testCase.name, () => testCase.run(provider))
})
