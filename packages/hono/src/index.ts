// The Hono adapter of the Scribe server.
//
// - Routing: https://hono.dev/docs/api/routing
// - Middleware (`c.res` after `next()`, `c.error`): https://hono.dev/docs/guides/middleware
import type { Handler, MiddlewareHandler } from 'hono'
import { StaleError, type ScribeServer } from '@scribe-ts/server'

/** Serves the Scribe routes: `app.all('/scribe/*', scribe(server))`. */
export function scribe(server: Pick<ScribeServer, 'fetch'>): Handler {
  return c => server.fetch(c.req.raw)
}

/**
 * The write wrapper (ADR 0010). Put it before a write route of the host. It opens a command
 * from the `X-Command` headers, so `record()` in the route sees it. It writes the log row and
 * sets `X-Command-Seq`. An answer of 400 or more rolls it back. A `StaleError` gives 409.
 */
export function scribeWrites(server: ScribeServer): MiddlewareHandler {
  return async (c, next) => {
    c.res = await server.logged(c.req.raw, async () => {
      await next()
      // Hono catches the error of the route and keeps it in `c.error`.
      if (c.error instanceof StaleError) throw c.error
      return c.res
    })
  }
}
