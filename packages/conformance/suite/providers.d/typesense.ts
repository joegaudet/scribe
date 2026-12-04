// The Typesense engine of `docker/docker-compose.yml`. It also exports the fixture tools of the
// hosted adapters: `recorder()` saves the requests of a suite run, `replay()` answers them in the
// unit tests (ADR 0005). Set `SCRIBE_RECORD=1` to write the fixtures again.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { typesense } from '../../../typesense/src/index.ts'
import { BOOKS, type ProviderEntry } from '../../src/index.ts'

/** One request of a suite run, and the answer of the engine. */
export interface Exchange {
  request: { method: string; path: string; body: unknown }
  response: { status: number; body: unknown }
}

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

const keyOf = (method: string, path: string, body: unknown) =>
  `${method} ${path} ${JSON.stringify(body)}`

const requestOf = (url: string | URL | Request, init: RequestInit = {}) => {
  const target = new URL(String(url), 'http://replay')
  return {
    method: init.method ?? 'GET',
    path: target.pathname + target.search,
    body: typeof init.body === 'string' ? parse(init.body) : null,
  }
}

/** A `fetch` that answers from recorded exchanges. A request with no record throws. */
export function replay(exchanges: Exchange[]): typeof fetch {
  const answers = new Map(
    exchanges.map(e => [keyOf(e.request.method, e.request.path, e.request.body), e.response]),
  )
  return ((url: string | URL | Request, init?: RequestInit) => {
    const { method, path, body } = requestOf(url, init)
    const answer = answers.get(keyOf(method, path, body))
    if (!answer) throw new Error(`No fixture for ${keyOf(method, path, body)}`)
    const text = typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body)
    return Promise.resolve(new Response(text, { status: answer.status }))
  }) as typeof fetch
}

/**
 * A `fetch` that records each request when `SCRIBE_RECORD` is set. `save()` writes the
 * exchanges to `file`, one for each different request.
 */
export function recorder(file: string) {
  const exchanges = new Map<string, Exchange>()
  const record = (async (url: string | URL | Request, init?: RequestInit) => {
    const response = await fetch(url, init)
    const request = requestOf(url, init)
    const text = await response.clone().text()
    exchanges.set(keyOf(request.method, request.path, request.body), {
      request,
      response: { status: response.status, body: parse(text) },
    })
    return response
  }) as typeof fetch
  return {
    fetch: process.env['SCRIBE_RECORD'] ? record : fetch,
    save() {
      if (process.env['SCRIBE_RECORD'] && exchanges.size > 0)
        writeFileSync(file, JSON.stringify([...exchanges.values()], null, 2) + '\n')
    },
  }
}

/** The folder of the fixtures of an adapter package. */
export const fixtures = (pkg: string, name: string) =>
  join(import.meta.dirname, '../../..', pkg, 'tests/fixtures', `${name}.json`)

const url = () => process.env['TYPESENSE_URL'] ?? ''
const apiKey = () => process.env['TYPESENSE_API_KEY'] ?? 'scribe-test-key'
const admin = (path: string, init: RequestInit = {}) =>
  fetch(`${url()}${path}`, {
    ...init,
    headers: { 'X-TYPESENSE-API-KEY': apiKey(), 'Content-Type': 'application/json' },
  })
const recording = recorder(fixtures('typesense', 'typesense'))

/** Typesense in Docker. It runs when `TYPESENSE_URL` is set. */
export default {
  name: 'typesense',
  requires: ['TYPESENSE_URL'],
  async setup() {
    await admin('/collections/books', { method: 'DELETE' })
    const created = await admin('/collections', {
      method: 'POST',
      body: JSON.stringify({
        name: 'books',
        fields: [
          { name: 'title', type: 'string' },
          { name: 'author', type: 'string', facet: true },
          { name: 'genre', type: 'string', facet: true },
          { name: 'year', type: 'int32', sort: true },
          { name: 'pages', type: 'int32', sort: true },
          { name: 'embedding', type: 'float[]', num_dim: 64 },
        ],
      }),
    })
    if (!created.ok) throw new Error(`typesense: ${await created.text()}`)
    const loaded = await admin('/collections/books/documents/import?action=create', {
      method: 'POST',
      body: BOOKS.map(book => JSON.stringify(book)).join('\n'),
    })
    if (!loaded.ok) throw new Error(`typesense: ${await loaded.text()}`)
  },
  make: () =>
    typesense({
      baseUrl: url(),
      apiKey: apiKey(),
      fetch: recording.fetch,
      queryBy: { books: ['title', 'author'] },
    }),
  async teardown() {
    recording.save()
    await admin('/collections/books', { method: 'DELETE' })
  },
} satisfies ProviderEntry
