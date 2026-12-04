// The conformance app as Next.js route handlers (`app/scribe/[...path]/route.ts`).
import { conformanceServer } from '../../../server/tests/conformance/app.ts'
import { scribeRoutes } from '../../src/index.ts'

export function routes() {
  return scribeRoutes(conformanceServer())
}

/** Serves the route handlers on Node, as `next start` does. */
export async function serve(port: number) {
  const { createServer } = await import('node:http')
  const { sendWebResponse, toWebRequest } = await import('@scribe-ts/server')
  const handlers = routes()
  createServer(async (req, res) => {
    const request = await toWebRequest(req, req.url ?? '/')
    const handler = handlers[request.method as keyof typeof handlers]
    await sendWebResponse(
      res,
      handler ? await handler(request) : new Response(null, { status: 405 }),
    )
  }).listen(port, '127.0.0.1')
}
