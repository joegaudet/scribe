import type { ErrorObject } from './types'

/** The request and response headers of the command log (ADR 0009, ADR 0010). */
export const HEADERS = {
  /** `<command.id>` or `<command.id>; scope=<kind>:<id>`. */
  command: 'X-Command',
  /** A UUID. Requests of one user action with the same group are one undo entry. */
  group: 'X-Command-Group',
  /** A UUID. A retry with the same client id applies nothing. */
  clientId: 'X-Command-Client-Id',
  /** `2`, `"2"`, `W/"2"`, or `*` for no check. */
  ifMatch: 'If-Match',
  /** The response: the sequence number of the log row. */
  seq: 'X-Command-Seq',
} as const

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: ErrorObject }

export interface CommandHeader {
  id: string
  /** `<kind>:<id>`, or null. A command with no scope goes on no undo list. */
  scope: string | null
}

export interface CommandHeaders {
  command: CommandHeader | null
  group: string | null
  clientId: string | null
  /** The version to check, or null for no check. */
  ifMatch: number | null
}

// Strict, because the history panel shows the id as a label and the server routes by the scope.
const ID = /^[a-z][A-Za-z0-9_.]{0,199}$/
const SCOPE = /^[a-z][a-z_-]{0,49}:\d{1,20}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const VERSION = /^(?:W\/)?"?(\d{1,15})"?$/

function badHeader(header: string, detail: string): ErrorObject {
  return { status: '400', code: 'bad-header', title: 'Bad header', detail, source: { header } }
}

function blank(value: string | null | undefined): value is null | undefined | '' {
  return value === null || value === undefined || value.trim() === ''
}

/** Reads `X-Command`. An empty or absent header gives null. */
export function parseCommandHeader(value: string | null | undefined): Parsed<CommandHeader | null> {
  if (blank(value)) return { ok: true, value: null }
  const [idPart = '', ...params] = value.split(';').map(part => part.trim())
  const fail = () =>
    ({
      ok: false,
      error: badHeader(
        HEADERS.command,
        'Expected <command.id> or <command.id>; scope=<kind>:<id>.',
      ),
    }) as const
  if (!ID.test(idPart) || params.length > 1) return fail()
  let scope: string | null = null
  if (params.length === 1) {
    const match = /^scope=(.*)$/.exec(params[0] ?? '')
    if (!match?.[1] || !SCOPE.test(match[1])) return fail()
    scope = match[1]
  }
  return { ok: true, value: { id: idPart, scope } }
}

/** Writes `X-Command`. */
export function formatCommandHeader({ id, scope }: CommandHeader): string {
  return scope ? `${id}; scope=${scope}` : id
}

/** Reads `If-Match`. `*` and no header give null: no version check. */
export function parseIfMatch(value: string | null | undefined): Parsed<number | null> {
  if (blank(value) || value.trim() === '*') return { ok: true, value: null }
  const match = VERSION.exec(value.trim())
  const weak = value.trim().startsWith('W/')
  const text = value.trim().replace(/^W\//, '')
  // A quote on one side only is malformed. A weak tag must have quotes.
  const quoted = text.startsWith('"') && text.endsWith('"') && text.length > 1
  if (!match?.[1] || text.startsWith('"') !== text.endsWith('"') || (weak && !quoted))
    return { ok: false, error: badHeader(HEADERS.ifMatch, 'Expected a version: 2, "2" or W/"2".') }
  return { ok: true, value: Number(match[1]) }
}

/** Reads a UUID header (`X-Command-Group`, `X-Command-Client-Id`). Gives it in lower case. */
export function parseUuidHeader(
  header: string,
  value: string | null | undefined,
): Parsed<string | null> {
  if (blank(value)) return { ok: true, value: null }
  if (!UUID.test(value.trim())) return { ok: false, error: badHeader(header, 'Expected a UUID.') }
  return { ok: true, value: value.trim().toLowerCase() }
}

/**
 * Reads the four request headers. `get` takes a lower-case name, as `Headers#get` and the Node
 * request objects do. The result has every error, so the response can list them all.
 */
export function readCommandHeaders(
  get: (name: string) => string | null | undefined,
): { ok: true; value: CommandHeaders } | { ok: false; errors: ErrorObject[] } {
  const command = parseCommandHeader(get(HEADERS.command.toLowerCase()))
  const group = parseUuidHeader(HEADERS.group, get(HEADERS.group.toLowerCase()))
  const clientId = parseUuidHeader(HEADERS.clientId, get(HEADERS.clientId.toLowerCase()))
  const ifMatch = parseIfMatch(get(HEADERS.ifMatch.toLowerCase()))
  const errors = [command, group, clientId, ifMatch].flatMap(r => (r.ok ? [] : [r.error]))
  if (errors.length > 0 || !command.ok || !group.ok || !clientId.ok || !ifMatch.ok)
    return { ok: false, errors }
  return {
    ok: true,
    value: {
      command: command.value,
      group: group.value,
      clientId: clientId.value,
      ifMatch: ifMatch.value,
    },
  }
}
