import { HEADERS, formatCommandHeader } from '@scribe-ts/protocol'
import { ifMatchValue, type RequestFetch } from './client'

/** The command that runs now: its headers go on each write of the host. */
export interface ActiveCommand {
  id: string
  /** `<kind>:<id>`, or null. */
  scope?: string | null
  /** A UUID. The default is a new one. */
  group?: string | null
  /** The version of the record that the command changes. */
  ifMatch?: number | null
}

/** The part of a WarpDrive request that the handler reads. Typed by shape: no dependency. */
export interface HandlerRequest {
  method?: string
  headers?: Headers
}

const READS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Adds `X-Command`, `X-Command-Group`, `X-Command-Client-Id` and `If-Match` to the writes of
 * the host while a command runs (ADR 0010). Use `wrap(fetch)` for a plain fetch, or `handler`
 * in the request manager of WarpDrive. Reads get no header.
 *
 * One command runs at a time: the palette runs one command, and the next waits.
 */
export class CommandSession {
  current: (ActiveCommand & { group: string }) | null = null

  /** Runs `fn` with `command` as the current command. */
  async run<T>(command: ActiveCommand, fn: () => Promise<T>): Promise<T> {
    const previous = this.current
    this.current = { ...command, group: command.group ?? crypto.randomUUID() }
    try {
      return await fn()
    } finally {
      this.current = previous
    }
  }

  /** The headers for one request of `method`. Empty outside a command, or for a read. */
  headers(method = 'GET'): Record<string, string> {
    const active = this.current
    if (!active || READS.has(method.toUpperCase())) return {}
    const headers: Record<string, string> = {
      [HEADERS.command]: formatCommandHeader({ id: active.id, scope: active.scope ?? null }),
      [HEADERS.group]: active.group,
      [HEADERS.clientId]: crypto.randomUUID(),
    }
    if (active.ifMatch !== undefined && active.ifMatch !== null)
      headers[HEADERS.ifMatch] = ifMatchValue(active.ifMatch)
    return headers
  }

  /** A fetch that adds the headers. */
  wrap(fetch: RequestFetch): RequestFetch {
    return request => {
      const extra = Object.entries(this.headers(request.method))
      if (extra.length === 0) return fetch(request)
      const headers = new Headers(request.headers)
      for (const [name, value] of extra) headers.set(name, value)
      return fetch(new Request(request, { headers }))
    }
  }

  /** A request handler with the shape of a WarpDrive handler. */
  readonly handler = {
    request: <R extends HandlerRequest, T>(
      context: { request: R },
      next: (request: R) => Promise<T>,
    ): Promise<T> => {
      const extra = Object.entries(this.headers(context.request.method))
      if (extra.length === 0) return next(context.request)
      const headers = new Headers(context.request.headers)
      for (const [name, value] of extra) headers.set(name, value)
      return next({ ...context.request, headers })
    },
  }
}
