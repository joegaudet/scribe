// `pnpm conformance`: each case of the command suite against each server of servers.json.
//
// An entry of kind `in-process` is the fake server. An entry of kind `http` is a real server:
// the suite runs `start` in `cwd` (relative to the repo root), waits until `GET <url>/commands`
// answers, runs the cases, and stops the process.
import { spawn, type ChildProcess } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { FakeCommandServer, conformanceApp } from '@scribe-ts/test-support'
import { commandCases, httpClient } from '../src/index.ts'
import type { ConformanceClient } from '../src/index.ts'

interface ServerEntry {
  name: string
  kind: 'in-process' | 'http'
  url?: string
  start?: string
  cwd?: string
  env?: Record<string, string>
  /** Seconds to wait for the first answer. The default is 60. */
  timeout?: number
}

const root = join(import.meta.dirname, '../../..')
const { servers } = JSON.parse(
  readFileSync(new URL('../servers.json', import.meta.url), 'utf8'),
) as { servers: ServerEntry[] }

async function waitFor(url: string, seconds: number, process: ChildProcess, log: () => string) {
  const end = Date.now() + seconds * 1000
  while (Date.now() < end) {
    if (process.exitCode !== null)
      throw new Error(`the server stopped (${process.exitCode}):\n${log()}`)
    try {
      const response = await fetch(`${url}/commands`)
      if (response.status < 500) return
    } catch {
      // Not listening yet.
    }
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  throw new Error(`no answer from ${url} after ${seconds}s:\n${log()}`)
}

for (const server of servers) {
  describe(`command suite: ${server.name}`, () => {
    let client: ConformanceClient
    let child: ChildProcess | undefined

    beforeAll(
      async () => {
        if (server.kind === 'in-process') {
          const fake = new FakeCommandServer(conformanceApp())
          client = httpClient('http://fake/scribe', request => fake.fetch(request))
          return
        }
        if (!server.url) throw new Error(`servers.json: ${server.name} has no url`)
        if (server.start) {
          let output = ''
          child = spawn(server.start, {
            cwd: join(root, server.cwd ?? '.'),
            env: { ...process.env, ...server.env },
            shell: true,
            detached: true,
          })
          child.stdout?.on('data', chunk => (output += String(chunk)))
          child.stderr?.on('data', chunk => (output += String(chunk)))
          await waitFor(server.url, server.timeout ?? 60, child, () => output.slice(-4000))
        }
        client = httpClient(server.url)
      },
      ((server.timeout ?? 60) + 5) * 1000,
    )

    afterAll(() => {
      // The shell and the server are one process group, so one signal stops both.
      if (child?.pid) process.kill(-child.pid, 'SIGTERM')
    })

    beforeEach(async () => {
      const reset = await client.request('POST', '/test/reset')
      if (reset.status >= 300)
        throw new Error(`${server.name}: POST /test/reset gave ${reset.status}`)
    })

    for (const testCase of commandCases()) it(testCase.name, () => testCase.run(client))
  })
}
