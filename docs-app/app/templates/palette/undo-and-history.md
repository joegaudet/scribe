# Undo and history

The palette keeps an undo stack. It holds local undos and server undos in one list, newest
first. The history panel shows the list, and it shows why an undo was refused.

## The undo stack

Create one `UndoStack`. Give it the commands client when you use server commands. Give it to
the palette with the `undo` option.

```ts
import { PaletteMachine, UndoStack } from '@scribe-ts/palette'

export const undo = new UndoStack({ client })

export const palette = new PaletteMachine({
  commands: localCommands,
  undo,
  server: { client, scope: () => 'notes:1' },
})
```

After a run, the palette adds entries to the stack:

- A local command with an `undo` function adds a local part. `undo` gets the return value of
  `run` and the context. Redo calls `run` again.
- A server command that is `undoable` adds a server part, when the run has a scope and a log
  number.
- Parts of the same user action have the same `group` and make one entry.

You can also add an entry yourself with `undo.push({ title, group, local, server })`.

## Undo and redo

```ts
await undo.undo() // the newest entry that is not undone
await undo.redo() // the oldest undone entry above the done ones
```

Both methods give `true` when the undo or redo happened, and `false` when it did not. The
stack has `entries`, `canUndo`, `canRedo`, `busy` and `refusal`. A new action drops the entries
that the user undid, because the user cannot redo them now.

A server part goes to the server. The client finds the history entry of the group with
`client.findEntry`, and then it calls `client.undo` or `client.redo`. The server reverts all
commands of the group, newest change first.

## Refusals

The server can refuse an undo. The stack keeps the entry and sets `refusal`. A refusal has a
`reason`:

| Reason         | Meaning                                                                |
| -------------- | ---------------------------------------------------------------------- |
| `stale`        | A record changed after the entry. The server answered 409 `stale`.     |
| `not-writable` | The server cannot do it now. For example, the entry is already undone. |
| `failed`       | A local undo threw an error, or the client failed.                     |

A `stale` refusal has the `actor` that changed the record, and the `version`. Call
`undo.dismiss()` to clear the refusal.

## The history panel

```gts
import { HistoryPanel } from '@scribe-ts/palette'

<template><HistoryPanel @undo={{undo}} /></template>
```

The panel shows the entries, newest first, with Undo and Redo buttons. An undone entry shows as
undone. When the stack has a refusal, the panel shows an alert with a Dismiss button. The text
comes from `refusalText`. With no entries, the panel says that there is no history.

## Test the history panel

`HistoryPanelHarness` has `entries`, `undo`, `redo`, `canUndo`, `refusal` and `dismiss`. This
test uses a local part and a server part. The fake server logs the server run.

```gts
import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { createCommandsClient } from '@scribe-ts/commands-client'
import { HistoryPanel, UndoStack } from '@scribe-ts/palette'
import { FakeCommandServer, HistoryPanelHarness, conformanceApp } from '@scribe-ts/test-support'

const G1 = '00000000-0000-4000-8000-0000000000a1'
const G2 = '00000000-0000-4000-8000-0000000000a2'

module('History panel', function (hooks) {
  setupRenderingTest(hooks)

  test('undoes and redoes the entries in one order', async function () {
    const server = new FakeCommandServer(conformanceApp())
    const client = createCommandsClient({
      baseUrl: 'http://scribe.test/scribe',
      fetch: server.fetch,
    })
    const undo = new UndoStack({ client })
    undo.push({
      title: 'Pin the note',
      group: G1,
      local: { undo: () => undefined, redo: () => undefined },
    })
    await client.run({
      command: 'note.rename',
      arguments: { title: 'A2' },
      context: { note: '1' },
      group: G2,
    })
    undo.push({
      title: 'Rename the note',
      group: G2,
      server: { scope: 'notes:1', group: G2, seq: 1 },
    })
    await render(<template><HistoryPanel @undo={{undo}} /></template>)
    const h = new HistoryPanelHarness(ember())
    await h.entries.should.eql(['Rename the note', 'Pin the note'])
    await h.undo()
    await h.entries.should.eql(['Rename the note (undone)', 'Pin the note'])
    await h.undo()
    await h.canUndo.should.equal(false)
    await h.redo()
    await h.entries.should.eql(['Rename the note (undone)', 'Pin the note'])
  })

  test('shows why a stale undo is refused', async function () {
    const server = new FakeCommandServer(conformanceApp())
    const client = createCommandsClient({
      baseUrl: 'http://scribe.test/scribe',
      fetch: server.fetch,
    })
    const undo = new UndoStack({ client })
    await client.run({
      command: 'note.rename',
      arguments: { title: 'A2' },
      context: { note: '1' },
      group: G1,
    })
    undo.push({
      title: 'Rename the note',
      group: G1,
      server: { scope: 'notes:1', group: G1, seq: 1 },
    })
    await client.run({ command: 'note.rename', arguments: { title: 'A3' }, context: { note: '1' } })
    await render(<template><HistoryPanel @undo={{undo}} /></template>)
    const h = new HistoryPanelHarness(ember())
    await h.undo()
    await h.refusal.should.match(/^Cannot undo "Rename the note"\. ada changed a record after it\./)
    await h.entries.should.eql(['Rename the note'])
    await h.dismiss()
    await h.refusal.should.equal(null)
  })
})
```

## What the server does

The server keeps one log row for each command, and one change row for each record that the
command wrote. A change row has the values before and after, and the versions. An undo checks
that each record is still at its logged version. If it is not, the undo is refused with 409
`stale`. See the page of your [server](../servers/protocol.md).
