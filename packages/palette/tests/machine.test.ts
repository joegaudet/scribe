import { beforeEach, describe, expect, it } from 'vitest'
import { waitFor } from '@switchyard-ts/core'
import { createCommandsClient } from '@scribe-ts/commands-client'
import { FakeCommandServer, FakeSearchProvider, conformanceApp } from '@scribe-ts/test-support'
import { CommandSession } from '@scribe-ts/commands-client'
import { defineCommand, type OptionLoader } from '../src/command.ts'
import { PaletteMachine, PaletteState } from '../src/machine.ts'
import { Recents } from '../src/recents.ts'
import { UndoStack } from '../src/undo-stack.ts'

const books = new FakeSearchProvider({
  books: {
    schema: { searchable: ['title'] },
    docs: [
      { id: '1', title: 'Dune' },
      { id: '2', title: 'Dracula' },
      { id: '3', title: 'Emma' },
    ] as never[],
  },
})

const at = (m: PaletteMachine, state: PaletteState) =>
  waitFor(m, x => x.matches(state), { timeout: 2000 })
/** Polls a condition: the async loads change fields without a transition. */
async function until(check: () => boolean) {
  for (let tries = 0; tries < 200 && !check(); tries++) await new Promise(r => setTimeout(r, 10))
  expect(check()).toBe(true)
}
const titles = (m: PaletteMachine) =>
  Object.fromEntries(m.sections.map(s => [s.title, s.items.map(i => i.label)]))

let ran: { id: string; args: Record<string, string>; context: Record<string, string> }[]
let undone: string[]
const letters: OptionLoader = async (q, { cursor }) => {
  const all = ['Ant', 'Bee', 'Cat', 'Dog'].filter(l => l.toLowerCase().includes(q.toLowerCase()))
  const start = Number(cursor ?? 0)
  return {
    options: all
      .slice(start, start + 2)
      .map(label => ({ label, value: label.toLowerCase(), preview: { name: label } })),
    next: start + 2 < all.length ? String(start + 2) : null,
  }
}

function local() {
  return [
    defineCommand({
      id: 'theme.toggle',
      title: 'Toggle the theme',
      keys: ['Mod+J'],
      run: ({ args, context }) => void ran.push({ id: 'theme.toggle', args, context }),
      undo: () => void undone.push('theme.toggle'),
    }),
    defineCommand({
      id: 'go.settings',
      title: 'Go to settings',
      section: 'go-to',
      run: ({ args, context }) => void ran.push({ id: 'go.settings', args, context }),
    }),
    defineCommand({
      id: 'note.pin',
      title: 'Pin the note',
      needs: ['note'],
      run: ({ args, context }) => void ran.push({ id: 'note.pin', args, context }),
    }),
    defineCommand({
      id: 'pet.pick',
      title: 'Pick a pet',
      steps: [
        { name: 'pet', title: 'Choose a pet', options: letters, preview: true },
        { name: 'book', title: 'Choose a book', options: { search: books, index: 'books' } },
      ],
      run: ({ args, context }) => void ran.push({ id: 'pet.pick', args, context }),
    }),
    defineCommand({
      id: 'broken',
      title: 'Break things',
      run: () => {
        throw new Error('It broke')
      },
    }),
  ]
}

beforeEach(() => {
  ran = []
  undone = []
})

describe('the palette statechart', () => {
  it('opens on the commands, in ranked sections', () => {
    const m = new PaletteMachine({ commands: local() })
    expect(m.matches(PaletteState.Closed)).toBe(true)
    m.open({ values: { note: '1' }, surfaces: [] })
    expect(m.matches(PaletteState.Commands)).toBe(true)
    expect(titles(m)).toEqual({
      Page: ['Pin the note'],
      'Go to': ['Go to settings'],
      App: ['Toggle the theme', 'Pick a pet', 'Break things'],
    })
  })

  it('takes the sections of the host, by rank', () => {
    const tools = defineCommand({
      id: 'tools.x',
      title: 'Tool',
      section: 'tools',
      run: () => undefined,
    })
    const m = new PaletteMachine({
      commands: [...local(), tools],
      sections: [{ id: 'tools', title: 'Tools', rank: 5 }],
    })
    m.open()
    expect(m.sections.map(s => s.title)).toEqual(['Tools', 'Go to', 'App'])
  })

  it('hides a command whose needs the context does not have', () => {
    const m = new PaletteMachine({ commands: local() })
    m.open()
    expect(titles(m)['Page']).toBeUndefined()
  })

  it('filters and ranks the commands as the user types, and shows the recents first', () => {
    const recents = new Recents()
    recents.add('go.settings')
    const m = new PaletteMachine({ commands: local(), recents })
    m.open()
    expect(titles(m)['Recent']).toEqual(['Go to settings'])
    expect(titles(m)['Go to']).toBeUndefined()
    m.type('togg')
    expect(titles(m)).toEqual({ App: ['Toggle the theme'] })
  })

  it('runs a command with no steps, closes, and keeps the recent and the undo entry', async () => {
    const recents = new Recents()
    const undo = new UndoStack()
    const m = new PaletteMachine({ commands: local(), recents, undo })
    m.open()
    m.type('togg')
    m.choose(m.items[0]!)
    await at(m, PaletteState.Closed)
    expect(ran.map(r => r.id)).toEqual(['theme.toggle'])
    expect(recents.ids).toEqual(['theme.toggle'])
    await undo.undo()
    expect(undone).toEqual(['theme.toggle'])
  })

  it('moves the active item with the arrows and chooses it with Enter', async () => {
    const m = new PaletteMachine({ commands: local() })
    m.open()
    m.move(1)
    expect(m.activeItem?.label).toBe('Toggle the theme')
    m.move(-1)
    m.move(-1)
    expect(m.activeItem?.label).toBe('Break things')
    m.enter()
    await at(m, PaletteState.Commands)
    expect(m.error).toBe('It broke')
  })

  it('walks the steps: pages of options, the next page, then a search step', async () => {
    const m = new PaletteMachine({ commands: local() })
    m.open()
    m.type('pick a pet')
    m.choose(m.items[0]!)
    expect(m.matches(PaletteState.Loading)).toBe(true)
    await at(m, PaletteState.Ready)
    expect(m.step?.title).toBe('Choose a pet')
    expect(m.items.map(i => i.label)).toEqual(['Ant', 'Bee'])
    expect(m.preview).toEqual({ name: 'Ant' })
    m.more()
    expect(m.matches(PaletteState.LoadingMore)).toBe(true)
    await at(m, PaletteState.Ready)
    expect(m.items.map(i => i.label)).toEqual(['Ant', 'Bee', 'Cat', 'Dog'])
    m.type('do')
    await at(m, PaletteState.Ready)
    expect(m.items.map(i => i.label)).toEqual(['Dog'])
    m.choose(m.items[0]!)
    await at(m, PaletteState.Ready)
    expect(m.step?.title).toBe('Choose a book')
    expect(m.query).toBe('')
    m.type('dra')
    await at(m, PaletteState.Ready)
    expect(m.items.map(i => i.label)).toEqual(['Dracula'])
    m.choose(m.items[0]!)
    await at(m, PaletteState.Closed)
    expect(ran[0]?.args).toEqual({ pet: 'dog', book: '2' })
  })

  it('goes back one step on Escape, then to the commands, then closes', async () => {
    const m = new PaletteMachine({ commands: local() })
    m.open()
    m.choose(m.items.find(i => i.label === 'Pick a pet')!)
    await at(m, PaletteState.Ready)
    m.choose(m.items[0]!)
    await at(m, PaletteState.Ready)
    m.escape()
    await at(m, PaletteState.Ready)
    expect(m.step?.name).toBe('pet')
    m.escape()
    expect(m.matches(PaletteState.Commands)).toBe(true)
    m.escape()
    expect(m.matches(PaletteState.Closed)).toBe(true)
  })

  it('accepts only Escape while a command runs', async () => {
    let finish: () => void = () => undefined
    const slow = defineCommand({
      id: 'slow',
      title: 'Slow',
      run: () => new Promise<void>(resolve => (finish = resolve)),
    })
    const m = new PaletteMachine({ commands: [slow] })
    m.open()
    m.choose(m.items[0]!)
    expect(m.matches(PaletteState.Running)).toBe(true)
    m.type('x')
    m.move(1)
    m.close()
    expect(m.query).toBe('')
    expect(m.matches(PaletteState.Running)).toBe(true)
    m.escape()
    expect(m.matches(PaletteState.Closed)).toBe(true)
    finish()
  })

  it('shows search hits in the Search section and gives the chosen hit to the host', async () => {
    const chosen: string[] = []
    const m = new PaletteMachine({
      commands: local(),
      search: { provider: books, index: 'books', onSelect: hit => void chosen.push(hit.id) },
      debounce: 0,
    })
    m.open()
    m.type('dune')
    await until(() => m.sections.some(s => s.title === 'Search'))
    expect(titles(m)['Search']).toEqual(['Dune'])
    m.choose(m.items.find(i => i.label === 'Dune')!)
    expect(chosen).toEqual(['1'])
    expect(m.matches(PaletteState.Closed)).toBe(true)
  })
})

describe('the command session', () => {
  it('adds the command headers to the host writes of a local run', async () => {
    const session = new CommandSession()
    const seen: Request[] = []
    const write = session.wrap(async request => (seen.push(request), new Response()))
    const save = defineCommand({
      id: 'note.save',
      title: 'Save the note',
      run: () => write(new Request('http://host/notes/1', { method: 'PATCH' })),
    })
    const m = new PaletteMachine({ commands: [save], session, scope: () => 'notes:1' })
    m.open()
    m.choose(m.items[0]!)
    await at(m, PaletteState.Closed)
    expect(seen[0]?.headers.get('X-Command')).toBe('note.save; scope=notes:1')
    expect(seen[0]?.headers.get('X-Command-Group')).toMatch(/^[0-9a-f-]{36}$/)
  })
})

describe('server commands', () => {
  let server: FakeCommandServer
  let client: ReturnType<typeof createCommandsClient>
  beforeEach(() => {
    server = new FakeCommandServer(conformanceApp())
    client = createCommandsClient({
      baseUrl: 'http://test/scribe',
      fetch: server.fetch,
      sleep: () => Promise.resolve(),
    })
  })

  const serverPalette = (extra = {}) =>
    new PaletteMachine({ commands: [], server: { client, scope: () => 'notes:1' }, ...extra })

  it('loads the catalog for the context on open', async () => {
    const m = serverPalette()
    m.open({ values: { note: '1' }, surfaces: [] })
    await until(() => m.items.length > 0)
    const labels = m.items.map(i => i.label)
    expect(labels).toContain('Rename the note')
    expect(titles(m)['Go to']).toEqual(['Go to the home page'])
  })

  it('loads the step options from the server and gives the result to the host', async () => {
    const results: unknown[] = []
    const m = serverPalette({
      onResult: (_c: unknown, result: unknown) => void results.push(result),
    })
    m.open()
    await until(() => m.items.length > 0)
    m.choose(m.items.find(i => i.label === 'Open a note')!)
    await at(m, PaletteState.Ready)
    expect(m.items.map(i => i.label)).toEqual(['Alpha', 'Beta', 'Gamma'])
    expect(m.preview).toEqual({ body: 'one' })
    m.choose(m.items[1]!)
    await at(m, PaletteState.Closed)
    expect(results).toEqual([{ href: '/notes/2' }])
  })

  it('shows the progress of a job', async () => {
    const m = serverPalette()
    m.open()
    await until(() => m.items.length > 0)
    m.choose(m.items.find(i => i.label === 'Export the notes')!)
    await at(m, PaletteState.Closed)
    expect(m.progress).toBe(1)
  })

  it('puts an undoable server run on the undo stack, and undo reverts it', async () => {
    const undo = new UndoStack({ client })
    const m = serverPalette({ undo })
    m.open({ values: { note: '1' }, surfaces: [] })
    await until(() => m.items.length > 0)
    m.choose(m.items.find(i => i.label === 'Delete the note')!)
    await at(m, PaletteState.Closed)
    expect(server.store.get('note', '1')).toBeUndefined()
    expect(undo.entries.map(e => e.title)).toEqual(['Delete the note'])
    await undo.undo()
    expect(server.store.get('note', '1')?.['title']).toBe('Alpha')
  })

  it('asks for a schema argument as typed text', async () => {
    const m = serverPalette()
    m.open({ values: { note: '1' }, surfaces: [] })
    await until(() => m.items.length > 0)
    // `note.rename` needs a title and has no step: the palette makes a step from the schema.
    m.choose(m.items.find(i => i.label === 'Rename the note')!)
    await at(m, PaletteState.Ready)
    expect(m.step?.title).toBe('title')
    m.type('New title')
    await at(m, PaletteState.Ready)
    m.enter()
    await at(m, PaletteState.Closed)
    expect(server.store.get('note', '1')?.['title']).toBe('New title')
  })
})
