import { MEDIA_TYPE } from '@scribe-ts/protocol'

/** The answer of one request: the status, the headers and the parsed body (or null). */
export interface ConformanceResponse {
  status: number
  headers: Headers
  // The suite reads JSON:API documents of every shape, so the body is untyped JSON.
  body: Json
}

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json }

export interface RequestInit {
  body?: unknown
  headers?: Record<string, string>
  /** The test user: `ada` (the default) or `bob`. It goes in `X-Test-User`. */
  user?: 'ada' | 'bob'
}

export interface ConformanceClient {
  request(method: string, path: string, init?: RequestInit): Promise<ConformanceResponse>
}

/**
 * A client for a server at `baseUrl` (the mount path of the Scribe routes). `fetchFn` is the
 * fetch function: the global one for a real server, or the `fetch` of a fake server.
 */
export function httpClient(
  baseUrl: string,
  fetchFn: (request: Request) => Promise<Response> = request => fetch(request),
): ConformanceClient {
  const base = baseUrl.replace(/\/$/, '')
  return {
    async request(method, path, init = {}) {
      const headers = new Headers({ accept: MEDIA_TYPE, 'x-test-user': init.user ?? 'ada' })
      for (const [name, value] of Object.entries(init.headers ?? {})) headers.set(name, value)
      if (init.body !== undefined) headers.set('content-type', MEDIA_TYPE)
      const response = await fetchFn(
        new Request(`${base}${path}`, {
          method,
          headers,
          ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
        }),
      )
      const text = await response.text()
      return {
        status: response.status,
        headers: response.headers,
        body: text === '' ? null : (JSON.parse(text) as Json),
      }
    },
  }
}
