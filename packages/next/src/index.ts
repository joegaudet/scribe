// The Next.js adapter of the Scribe server. It uses only the Web `Request` and `Response` of
// route handlers: https://nextjs.org/docs/app/building-your-application/routing/route-handlers
import type { ScribeServer } from '@scribe-ts/server'

type RouteHandler = (request: Request) => Promise<Response>

/**
 * The route handlers of the Scribe routes. In `app/scribe/[...path]/route.ts`:
 * `export const { GET, POST } = scribeRoutes(server)`.
 */
export function scribeRoutes(server: Pick<ScribeServer, 'fetch'>): {
  GET: RouteHandler
  POST: RouteHandler
} {
  const handler: RouteHandler = request => server.fetch(request)
  return { GET: handler, POST: handler }
}

/**
 * The write wrapper (ADR 0010) for a route handler of the host. It opens a command from the
 * `X-Command` headers, so `record()` in the handler sees it. It writes the log row and sets
 * `X-Command-Seq`. An answer of 400 or more rolls it back. A `StaleError` gives 409.
 */
export function logged<C extends unknown[]>(
  server: ScribeServer,
  handler: (request: Request, ...rest: C) => Response | Promise<Response>,
): (request: Request, ...rest: C) => Promise<Response> {
  return (request, ...rest) => server.logged(request, () => handler(request, ...rest))
}
