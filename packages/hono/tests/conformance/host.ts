// The conformance app on Hono. `pnpm conformance` serves it with @hono/node-server.
import { Hono } from 'hono'
import { conformanceServer } from '../../../server/tests/conformance/app.ts'
import { scribe } from '../../src/index.ts'

export function app(): Hono {
  const hono = new Hono()
  hono.all('/scribe/*', scribe(conformanceServer()))
  return hono
}

export async function serve(port: number) {
  const { serve: listen } = await import('@hono/node-server')
  listen({ fetch: app().fetch, port, hostname: '127.0.0.1' })
}
