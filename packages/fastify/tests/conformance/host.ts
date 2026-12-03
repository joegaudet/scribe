// The conformance app on Fastify. `pnpm conformance` starts it on a fixed port.
import Fastify from 'fastify'
import { conformanceServer } from '../../../server/tests/conformance/app.ts'
import type { Host } from '../../../server/tests/conformance/suite.ts'
import { scribe } from '../../src/index.ts'

export async function start(port = 0): Promise<Host> {
  const app = Fastify()
  await app.register(scribe, { server: conformanceServer() })
  const address = await app.listen({ port, host: '127.0.0.1' })
  return { url: `${address}/scribe`, close: () => app.close() }
}

export const serve = (port: number) => start(port)
