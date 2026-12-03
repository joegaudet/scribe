// The conformance app on Express. `pnpm conformance` starts it on a fixed port (start.ts).
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import express from 'express'
import { conformanceServer } from '../../../server/tests/conformance/app.ts'
import type { Host } from '../../../server/tests/conformance/suite.ts'
import { scribe } from '../../src/index.ts'

export async function start(port = 0): Promise<Host> {
  const app = express()
  app.use('/scribe', scribe(conformanceServer()))
  const server = app.listen(port, '127.0.0.1')
  await once(server, 'listening')
  const { port: bound } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${bound}/scribe`,
    close: () => new Promise<void>(resolve => server.close(() => resolve())),
  }
}

export const serve = (port: number) => start(port)
