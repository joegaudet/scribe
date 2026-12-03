import { describe, expect, it } from 'vitest'
import { SearchError } from '@scribe-ts/core'
import { FakeCommandServer, FakeSearchProvider, checkSchema } from '../src/index.ts'

const docs = [
  { id: '1', title: 'Dune' },
  { id: '2', title: 'Dracula' },
]

describe('FakeSearchProvider', () => {
  it('keeps each query, in order', async () => {
    const fake = new FakeSearchProvider({ books: { schema: { searchable: ['title'] }, docs } })
    await fake.search('books', { q: 'du' })
    await fake.search('books', { q: 'dr' })
    expect(fake.queries.map(r => r.query.q)).toEqual(['du', 'dr'])
  })

  it('throws the queued failures once each, then answers', async () => {
    const failure = new SearchError('rate-limit', 'Slow down', { provider: 'fake', status: 429 })
    const fake = new FakeSearchProvider(
      { books: { schema: { searchable: ['title'] }, docs } },
      { failures: [failure] },
    )
    await expect(fake.search('books', { q: 'dune' })).rejects.toBe(failure)
    await expect(fake.search('books', { q: 'dune' })).resolves.toMatchObject({ total: 1 })
  })

  it('stops a delayed search when its signal aborts', async () => {
    const fake = new FakeSearchProvider(
      { books: { schema: { searchable: ['title'] }, docs } },
      { delay: 1000 },
    )
    const controller = new AbortController()
    const search = fake.search('books', { q: 'dune', signal: controller.signal })
    controller.abort(new Error('typed again'))
    await expect(search).rejects.toThrow('typed again')
  })

  it('refuses a feature that it does not support', async () => {
    const fake = new FakeSearchProvider(
      { books: { schema: { searchable: ['title'] }, docs } },
      { supports: [] },
    )
    await expect(fake.search('books', { q: '', facets: ['title'] })).rejects.toMatchObject({
      kind: 'unsupported',
    })
  })
})

describe('FakeCommandServer', () => {
  it('answers 404 outside its mount path and for an unknown route', async () => {
    const fake = new FakeCommandServer({ commands: [] })
    expect((await fake.fetch(new Request('http://x/other/commands'))).status).toBe(404)
    expect((await fake.fetch(new Request('http://x/scribe/nope'))).status).toBe(404)
  })

  it('has no test routes unless the config asks for them', async () => {
    const fake = new FakeCommandServer({ commands: [] })
    expect(
      (await fake.fetch(new Request('http://x/scribe/test/reset', { method: 'POST' }))).status,
    ).toBe(404)
  })

  it('answers 500 command-failed when a command throws, and keeps no change', async () => {
    const fake = new FakeCommandServer({
      commands: [
        {
          id: 'note.broken',
          title: 'Broken',
          run: ({ store }) => {
            store.create('note', { id: '1', title: 'half' })
            throw new Error('disk full')
          },
        },
      ],
    })
    const response = await fake.fetch(
      new Request('http://x/scribe/command-runs', {
        method: 'POST',
        body: JSON.stringify({
          data: { type: 'command-runs', attributes: { command: 'note.broken', arguments: {} } },
        }),
      }),
    )
    expect(response.status).toBe(500)
    expect(await response.json()).toMatchObject({
      errors: [{ code: 'command-failed', detail: 'disk full' }],
    })
    expect(fake.store.all('note')).toEqual([])
  })
})

describe('checkSchema', () => {
  it('checks numbers, integers, booleans and enums', () => {
    const schema = {
      type: 'object',
      properties: {
        n: { type: 'integer', minimum: 1, maximum: 3 },
        b: { type: 'boolean' },
        e: { type: 'string', enum: ['a', 'b'] },
      },
    }
    expect(checkSchema(schema, { n: 2, b: true, e: 'a' })).toEqual([])
    expect(checkSchema(schema, { n: 1.5, b: 'yes', e: 'c' }).map(p => p.path)).toEqual([
      '/n',
      '/b',
      '/e',
    ])
    expect(checkSchema(schema, { n: 9 })).toEqual([{ path: '/n', detail: 'must be 3 or less' }])
  })
})
