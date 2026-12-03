// The search suite on fixtures that `pnpm conformance` recorded from OpenSearch in Docker.
import { readFileSync } from 'node:fs'
import { describe, it } from 'vitest'
import { searchCases } from '../../conformance/src/index.ts'
import { replay, type Exchange } from '../../conformance/suite/providers.d/typesense.ts'
import { elasticsearch } from '../src/index.ts'

const exchanges = JSON.parse(
  readFileSync(new URL('fixtures/opensearch.json', import.meta.url), 'utf8'),
) as Exchange[]
const provider = elasticsearch({
  baseUrl: 'http://localhost:19201',
  flavor: 'opensearch',
  fetch: replay(exchanges),
  fields: { books: ['title', 'author'] },
  keywordFields: { author: 'author.keyword' },
})

describe('the search suite on recorded OpenSearch fixtures', () => {
  for (const testCase of searchCases())
    if (testCase.requires.every(feature => provider.supports.includes(feature)))
      it(testCase.name, () => testCase.run(provider))
})
