import type { ErrorCode, ErrorObject } from '@scribe-ts/protocol'

/** An error that the server sends as a JSON:API error document. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly errors: ErrorObject[],
  ) {
    super(errors[0]?.title ?? 'error')
  }
}

export function errorObject(
  status: number,
  code: ErrorCode,
  title: string,
  extra: Partial<ErrorObject> = {},
): ErrorObject {
  return { status: String(status), code, title, ...extra }
}

export const notFound = (what: string, extra: Partial<ErrorObject> = {}) =>
  new HttpError(404, [errorObject(404, 'not-found', `${what} does not exist`, extra)])

export const forbidden = () => new HttpError(403, [errorObject(403, 'forbidden', 'Not allowed')])

export const invalid = (pointer: string, detail: string, title = 'Invalid argument') =>
  new HttpError(422, [
    errorObject(422, 'invalid-arguments', title, { detail, source: { pointer } }),
  ])

/**
 * A record is not at the version that the client expects. The server answers 409 `stale`, with
 * the user and the log position of the last logged write of the record.
 */
export class StaleError extends Error {
  constructor(
    readonly model: string,
    readonly objectId: string,
    readonly version: number | null,
  ) {
    super(`${model} ${objectId} is at version ${String(version)}`)
  }
}
