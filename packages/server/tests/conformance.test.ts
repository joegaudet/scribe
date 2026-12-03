// The command suite of `@scribe-ts/conformance`, in process, against the conformance app of
// this package. The host adapters run the same suite over HTTP (`pnpm conformance`).
import { beforeEach, describe, it } from 'vitest'
import { commandCases, httpClient, tokenCases } from '../../conformance/src/index.ts'
import { conformanceServer } from './conformance/app.ts'

describe('the conformance app on @scribe-ts/server', () => {
  const app = conformanceServer()
  const client = httpClient('http://test/scribe', request => app.fetch(request))

  beforeEach(async () => {
    await client.request('POST', '/test/reset')
  })

  for (const testCase of commandCases()) it(testCase.name, () => testCase.run(client))
  for (const testCase of tokenCases()) it(testCase.name, () => testCase.run(client))
})
