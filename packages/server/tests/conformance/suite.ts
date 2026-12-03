// Runs the command and token cases of `@scribe-ts/conformance` against one host. Each host
// adapter test calls it with a client for the conformance app on that host.
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  commandCases,
  httpClient,
  tokenCases,
  type ConformanceClient,
} from '../../../conformance/src/index.ts'

export interface Host {
  /** The base URL of the Scribe routes, or a fetch function for a host with no socket. */
  url: string
  fetch?: (request: Request) => Promise<Response>
  close?(): Promise<void> | void
}

export function hostSuite(name: string, start: () => Promise<Host>): void {
  describe(`the conformance app on ${name}`, () => {
    let host: Host
    let client: ConformanceClient
    beforeAll(async () => {
      host = await start()
      client = host.fetch ? httpClient(host.url, host.fetch) : httpClient(host.url)
    })
    afterAll(() => host.close?.())
    beforeEach(async () => {
      const reset = await client.request('POST', '/test/reset')
      if (reset.status !== 204) throw new Error(`POST /test/reset gave ${reset.status}`)
    })
    for (const testCase of commandCases()) it(testCase.name, () => testCase.run(client))
    for (const testCase of tokenCases()) it(testCase.name, () => testCase.run(client))
  })
}
