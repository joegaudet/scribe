import type { IncomingMessage, ServerResponse } from 'node:http'

/**
 * Makes a Web `Request` from a Node request, for the Express and Fastify adapters. `path` is
 * the full path with the query. `body` is the body that a body parser of the host already
 * read: a string, a `Buffer` or parsed JSON. With no body, the stream of the request is read.
 */
export async function toWebRequest(
  req: IncomingMessage,
  path: string,
  body?: unknown,
): Promise<Request> {
  const headers = new Headers()
  for (const [name, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) for (const item of value) headers.append(name, item)
    else if (value !== undefined) headers.set(name, value)
  }
  const method = (req.method ?? 'GET').toUpperCase()
  const url = `http://${req.headers.host ?? 'localhost'}${path}`
  if (method === 'GET' || method === 'HEAD') return new Request(url, { method, headers })
  let payload: Buffer
  if (typeof body === 'string' || Buffer.isBuffer(body)) payload = Buffer.from(body)
  else if (body !== undefined && body !== null) payload = Buffer.from(JSON.stringify(body))
  else {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(Buffer.from(chunk as Buffer))
    payload = Buffer.concat(chunks)
  }
  // The body of the Web request is new, so the old length can be wrong.
  headers.delete('content-length')
  return new Request(url, { method, headers, body: new Uint8Array(payload) })
}

/** Writes a Web `Response` to a Node response. */
export async function sendWebResponse(res: ServerResponse, response: Response): Promise<void> {
  res.statusCode = response.status
  response.headers.forEach((value, name) => res.setHeader(name, value))
  res.end(Buffer.from(await response.arrayBuffer()))
}
