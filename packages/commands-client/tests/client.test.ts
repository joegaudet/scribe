import { beforeEach, describe, expect, it } from 'vitest'
import { HEADERS } from '@scribe-ts/protocol'
// shortcut: a relative import, because @scribe-ts/test-support is not a devDependency of this
// package (the lockfile is frozen for the tracks). Use the package name when it is one.
import {
  FakeCommandServer,
  conformanceApp,
} from '../../test-support/src/fake-command-server/index.ts'
import { CommandError, CommandSession, createCommandsClient } from '../src/index.ts'

const BASE = 'http://test/scribe'
let server: FakeCommandServer
let requests: Request[]

function client(
  extra: Parameters<typeof createCommandsClient>[0] extends infer O ? Partial<O> : never = {},
) {
  return createCommandsClient({
    baseUrl: BASE,
    fetch: request => {
      requests.push(request.clone())
      return server.fetch(request)
    },
    sleep: () => Promise.resolve(),
    ...extra,
  })
}

beforeEach(() => {
  server = new FakeCommandServer(conformanceApp())
  requests = []
})

describe('catalog', () => {
  it('lists all commands with no context', async () => {
    const commands = await client().catalog()
    expect(commands.map(c => c.id)).toContain('note.rename')
    expect(requests[0]?.headers.get('accept')).toBe('application/vnd.api+json')
  })

  it('sends filter[context] and gets only the commands whose needs the context has', async () => {
    const ids = (await client().catalog({ context: [] })).map(c => c.id)
    expect(ids).not.toContain('note.rename')
    const withNote = (await client().catalog({ context: ['note'] })).map(c => c.id)
    expect(withNote).toContain('note.rename')
    expect(new URL(requests[1]!.url).searchParams.get('filter[context]')).toBe('note')
  })

  it('sends the extra headers of the host', async () => {
    await client({ headers: () => ({ 'X-Test-User': 'bob' }) }).catalog()
    expect(requests[0]?.headers.get('x-test-user')).toBe('bob')
  })
})

describe('options', () => {
  it('gets one page of options and follows links.next', async () => {
    const c = client()
    const first = await c.options('note.open', 'note', { size: 2 })
    expect(first.options.map(o => o.attributes.label)).toEqual(['Alpha', 'Beta'])
    expect(first.next).not.toBeNull()
    const second = await c.more(first.next!)
    expect(second.options.map(o => o.attributes.label)).toEqual(['Gamma'])
    expect(second.next).toBeNull()
  })

  it('sends the typed text', async () => {
    const page = await client().options('note.open', 'note', { q: 'gam' })
    expect(page.options.map(o => o.attributes.value)).toEqual(['3'])
  })
})

describe('run', () => {
  it('answers 201 for a fast command, with the sequence of a logged write', async () => {
    const outcome = await client().run({
      command: 'note.rename',
      arguments: { title: 'New' },
      context: { note: '1' },
    })
    expect(outcome.status).toBe(201)
    expect(outcome.run.attributes.status).toBe('done')
    expect(outcome.seq).toBe(1)
  })

  it('sends the command headers', async () => {
    const group = '00000000-0000-4000-8000-00000000000a'
    await client().run({
      command: 'note.rename',
      arguments: { title: 'New' },
      context: { note: '1' },
      scope: 'notes:1',
      group,
      ifMatch: 1,
    })
    const headers = requests[0]!.headers
    expect(headers.get(HEADERS.command)).toBe('note.rename; scope=notes:1')
    expect(headers.get(HEADERS.group)).toBe(group)
    expect(headers.get(HEADERS.clientId)).toMatch(/^[0-9a-f-]{36}$/)
    expect(headers.get(HEADERS.ifMatch)).toBe('"1"')
  })

  it('answers 202 for a job, and wait() polls it to the end with progress', async () => {
    const c = client()
    const outcome = await c.run({ command: 'note.export' })
    expect(outcome.status).toBe(202)
    const progress: (number | null | undefined)[] = []
    const done = await c.wait(outcome.run, {
      onProgress: run => progress.push(run.attributes.progress),
    })
    expect(done.attributes.status).toBe('done')
    expect(done.attributes.result).toEqual({ count: 3 })
    expect(progress).toEqual([0.5, 1])
  })

  it('waits longer between polls, up to a limit (backoff)', async () => {
    const waits: number[] = []
    server = new FakeCommandServer({
      commands: [
        {
          id: 'slow.job',
          title: 'Slow',
          run: () => ({
            job: [
              { status: 'running' },
              { status: 'running' },
              { status: 'running' },
              { status: 'running' },
              { status: 'done', result: 1 },
            ],
          }),
        },
      ],
    })
    const c = client({
      sleep: ms => (waits.push(ms), Promise.resolve()),
      backoff: { first: 100, max: 300 },
    })
    const outcome = await c.run({ command: 'slow.job' })
    await c.wait(outcome.run)
    expect(waits).toEqual([100, 200, 300, 300, 300])
  })

  it('stops polling when the signal aborts', async () => {
    const c = client()
    const outcome = await c.run({ command: 'note.export' })
    const controller = new AbortController()
    controller.abort(new Error('closed'))
    await expect(c.wait(outcome.run, { signal: controller.signal })).rejects.toThrow('closed')
  })

  it('answers 200 with the first result for a retry with the same client id', async () => {
    const c = client()
    const clientId = '00000000-0000-4000-8000-00000000000b'
    const input = { command: 'note.create', arguments: { title: 'X' }, clientId }
    const first = await c.run(input)
    const retry = await c.run(input)
    expect(retry.status).toBe(200)
    expect(retry.run.attributes.result).toEqual(first.run.attributes.result)
  })

  it('throws a CommandError with the errors of the server', async () => {
    const error = await client()
      .run({ command: 'note.rename', arguments: {}, context: { note: '1' } })
      .catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(CommandError)
    expect((error as CommandError).status).toBe(422)
    expect((error as CommandError).code).toBe('invalid-arguments')
  })

  it('gives the stale meta of a 409', async () => {
    const error = (await client()
      .run({
        command: 'note.rename',
        arguments: { title: 'N' },
        context: { note: '1' },
        ifMatch: 0,
      })
      .catch((caught: unknown) => caught)) as CommandError
    expect(error.code).toBe('stale')
    expect(error.stale).toMatchObject({ version: 1 })
  })
})

describe('history, undo and redo', () => {
  it('lists the history of a scope, newest first, and undoes and redoes an entry', async () => {
    const c = client()
    const group = '00000000-0000-4000-8000-00000000000c'
    await c.run({
      command: 'note.rename',
      arguments: { title: 'A2' },
      context: { note: '1' },
      group,
    })
    await c.run({ command: 'note.rename', arguments: { title: 'B2' }, context: { note: '2' } })
    const page = await c.history('notes:1')
    expect(page.entries.map(e => e.attributes.command)).toEqual(['note.rename', 'note.rename'])
    const entry = await c.findEntry('notes:1', { group })
    expect(entry?.attributes.group).toBe(group)
    const undone = await c.undo(entry!.id)
    expect(undone.attributes.undone).toBe(true)
    expect(server.store.get('note', '1')?.['title']).toBe('Alpha')
    const redone = await c.redo(entry!.id)
    expect(redone.attributes.undone).toBe(false)
  })

  it('finds an entry by its sequence number', async () => {
    const c = client()
    const { seq } = await c.run({ command: 'note.create', arguments: { title: 'X' } })
    const entry = await c.findEntry('notes:1', { seq: seq! })
    expect(entry?.attributes.seq).toBe(seq)
  })

  it('throws not-writable for a second undo', async () => {
    const c = client()
    const { seq } = await c.run({ command: 'note.create', arguments: { title: 'X' } })
    const entry = await c.findEntry('notes:1', { seq: seq! })
    await c.undo(entry!.id)
    await expect(c.undo(entry!.id)).rejects.toMatchObject({ code: 'not-writable' })
  })
})

describe('CommandSession', () => {
  const group = '00000000-0000-4000-8000-00000000000d'

  it('adds no header outside a command', async () => {
    const session = new CommandSession()
    const seen: Request[] = []
    const fetch = session.wrap(async (request: Request) => (seen.push(request), new Response()))
    await fetch(new Request('http://host/notes/1', { method: 'PATCH' }))
    expect(seen[0]?.headers.get(HEADERS.command)).toBeNull()
  })

  it('adds the command headers to the host writes while a command runs', async () => {
    const session = new CommandSession()
    const seen: Request[] = []
    const fetch = session.wrap(async (request: Request) => (seen.push(request), new Response()))
    await session.run({ id: 'note.rename', scope: 'notes:1', group, ifMatch: 4 }, async () => {
      await fetch(new Request('http://host/notes/1', { method: 'PATCH' }))
      await fetch(new Request('http://host/notes/1'))
    })
    const [write, read] = seen
    expect(write?.headers.get(HEADERS.command)).toBe('note.rename; scope=notes:1')
    expect(write?.headers.get(HEADERS.group)).toBe(group)
    expect(write?.headers.get(HEADERS.clientId)).toMatch(/^[0-9a-f-]{36}$/)
    expect(write?.headers.get(HEADERS.ifMatch)).toBe('"4"')
    expect(read?.headers.get(HEADERS.command)).toBeNull()
    expect(session.current).toBeNull()
  })

  it('is a request handler with the shape of a WarpDrive handler', async () => {
    const session = new CommandSession()
    let sent: { headers?: Headers } | undefined
    await session.run({ id: 'note.delete', group }, () =>
      session.handler.request(
        { request: { method: 'DELETE', url: '/notes/1', headers: new Headers({ a: 'b' }) } },
        request => ((sent = request), Promise.resolve('ok')),
      ),
    )
    expect(sent?.headers?.get('a')).toBe('b')
    expect(sent?.headers?.get(HEADERS.command)).toBe('note.delete')
  })

  it('lets the server log the host write as part of the command', async () => {
    const session = new CommandSession()
    const fetch = session.wrap(server.fetch)
    const response = await session.run({ id: 'note.rename', scope: 'notes:1', group }, () =>
      fetch(
        new Request(`${BASE}/command-runs`, {
          method: 'POST',
          headers: { 'content-type': 'application/vnd.api+json' },
          body: JSON.stringify({
            data: {
              type: 'command-runs',
              attributes: {
                command: 'note.rename',
                arguments: { title: 'Z' },
                context: { note: '1' },
              },
            },
          }),
        }),
      ),
    )
    expect(response.headers.get(HEADERS.seq)).toBe('1')
    const entry = await client().findEntry('notes:1', { group })
    expect(entry).not.toBeNull()
  })
})
