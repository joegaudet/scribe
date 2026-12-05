# @scribe-ts/palette

The Scribe command palette for Ember: commands, key bindings, steps, the preview pane, the
cheatsheet, undo and history.

Part of [Scribe](https://joegaudet.com/scribe/). Not released yet. The decisions are in ADR
0007, 0008, 0010 and 0030.

## Commands

A command is a class. Its static fields give its settings, and its methods do the work. The
palette gives each instance the owner of the app, so `@service` works.

```ts
import { service } from '@ember/service'
import { Command, CommandRegistry, type Run, type Undo } from '@scribe-ts/palette'

export class PinNote extends Command {
  static id = 'note.pin'
  static title = 'Pin the note'
  static keys = ['Mod+P'] // ⌘P on macOS, Ctrl+P on other platforms
  static needs = ['note'] as const // the command shows only when the context has `note`

  @service declare notes: NotesService

  run({ context }: Run<typeof PinNote>) {
    return this.notes.pin(context.note) // context.note is a string
  }

  undo(_result: unknown, { context }: Undo<typeof PinNote>) {
    return this.notes.unpin(context.note)
  }
}

// It refuses a bad id and a second class with the same id.
export const commands = new CommandRegistry([PinNote])
```

A step asks for an argument. Its options come from a function (in pages), from a search
provider, from the `options` method of the command, or from the command server:

```ts
static steps = [
  { name: 'book', title: 'Choose a book', options: { search: scribe.books, index: 'books' } },
  {
    name: 'color',
    title: 'Choose a color',
    options: async (q, { cursor }) => loadColors(q, cursor),
    preview: true,
  },
] as const
```

## The palette

```gts
import { CommandPalette, PaletteMachine, Recents, UndoStack } from '@scribe-ts/palette'

const undo = new UndoStack({ client })
const palette = new PaletteMachine({
  commands,
  recents: new Recents({ storageKey: 'palette-recents' }),
  undo,
  server: { client, scope: context => `notes:${context.note ?? 1}` },
  search: {
    provider: scribe.books,
    index: 'books',
    onSelect: hit => router.transitionTo('book', hit.id),
  },
})

<template><CommandPalette @palette={{palette}} /></template>
```

`Mod+K` opens the palette. The arrows move the active item, Enter chooses it, and Escape goes
one step back. While a command runs, only Escape works.

Give context from the DOM with the modifier:

```gts
<article {{commandContext note=@note.id}}>…</article>
<div {{commandContext surface="editor"}}>…</div>
```

## Cheatsheet and history

```gts
<Cheatsheet @palette={{palette}} />
<HistoryPanel @undo={{undo}} />
```

## Tests

The harnesses are in `@scribe-ts/test-support`: `PaletteHarness`, `MenuItemHarness`,
`PreviewPaneHarness`, `CheatsheetHarness` and `HistoryPanelHarness`.

```ts
const palette = new PaletteHarness(ember())
await palette.type('pin')
await palette.labels.should.eql(['Pin the note'])
```

`settled()` waits for a command that runs. So a render test cannot read the Running state
while the run continues. Test it on the `PaletteMachine` in a unit test.
