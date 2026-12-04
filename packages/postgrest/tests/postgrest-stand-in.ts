// A small stand-in for PostgREST in tests: `POST /rpc/<fn>` calls the function with the named
// arguments of the body, and an error with SQLSTATE `PTxyz` answers HTTP xyz, as PostgREST
// does (https://docs.postgrest.org/en/stable/references/errors.html). No network.
import type { PGlite } from '@electric-sql/pglite'

export function postgrestStandIn(db: PGlite) {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init)
    const name = /\/rpc\/([a-z_]+)$/.exec(new URL(request.url).pathname)?.[1]
    if (request.method !== 'POST' || !name) return new Response(null, { status: 404 })
    const args = (await request.json()) as Record<string, unknown>
    const keys = Object.keys(args)
    const call = keys.map((key, i) => `${key} => $${i + 1}::jsonb`).join(', ')
    try {
      const { rows } = await db.query<{ r: unknown }>(
        `SELECT ${name}(${call}) AS r`,
        keys.map(key => JSON.stringify(args[key])),
      )
      return Response.json(rows[0]?.r ?? null)
    } catch (caught) {
      const error = caught as { code?: string; message: string; hint?: string; detail?: string }
      const status = /^PT\d{3}$/.test(error.code ?? '') ? Number(error.code?.slice(2)) : 400
      return Response.json(
        {
          code: error.code,
          message: error.message,
          details: error.detail ?? null,
          hint: error.hint ?? null,
        },
        { status },
      )
    }
  }
}
