// The search suite on fixtures that follow the documented Pinecone schema. They are not recorded
// from the engine: Pinecone has no Docker image (ADR 0005). The matches come from the cosine of
// the vectors of BOOKS, in the response shape of the `query` operation:
// https://docs.pinecone.io/reference/api/latest/data-plane/query (QueryResponse, rpcStatus)
// https://docs.pinecone.io/guides/search/filter-by-metadata (the filter of the fantasy case)
// The 404 is the answer of the proxy of the host for an unknown index, in the rpcStatus shape.
import { readFileSync } from 'node:fs'
import { describe, it } from 'vitest'
import { embed, searchCases } from '../../conformance/src/index.ts'
import { replay, type Exchange } from '../../conformance/suite/providers.d/typesense.ts'
import { pinecone } from '../src/index.ts'

const exchanges = JSON.parse(
  readFileSync(new URL('fixtures/pinecone.json', import.meta.url), 'utf8'),
) as Exchange[]
const provider = pinecone({
  baseUrl: 'https://proxy.example.com/pinecone',
  embed,
  fetch: replay(exchanges),
})

describe('the search suite on Pinecone fixtures', () => {
  for (const testCase of searchCases())
    if (testCase.requires.every(feature => provider.supports.includes(feature)))
      it(testCase.name, () => testCase.run(provider))
})
