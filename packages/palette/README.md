# @scribe-ts/palette

The Scribe command palette for Ember: commands, key bindings, steps, the preview pane, the
cheatsheet, undo and history.

Part of [Scribe](https://ember-workbench.dev/scribe/). Not released yet. The decisions are in ADR
0007, 0008, 0010 and 0030.

## Commands

```ts
import { defineCommand } from '@scribe-ts/palette'

export const pin = defineCommand({
  id: 'note.pin',
  title: 'Pin the note',
  keys: ['Mod+P'], // ⌘P on macOS, Ctrl+P on other platforms
  needs: ['note'], // the command shows only when the context has `note`
  run: ({ context }) => notes.pin(context.note),
  undo: (_result, { context }) => notes.unpin(context.note),
})
```

A step asks for an argument. Its options come from a function (in pages), from a search
provider, or from the command server:

```ts
steps: [
  { name: 'book', title: 'Choose a book', options: { search: scribe.books, index: 'books' } },
  {
    name: 'color',
    title: 'Choose a color',
    options: async (q, { cursor }) => loadColors(q, cursor),
    preview: true,
  },
]
```

## The palette

```gts
import { CommandPalette, PaletteMachine, Recents, UndoStack } from '@scribe-ts/palette'

const undo = new UndoStack({ client })
const palette = new PaletteMachine({
  commands: [pin],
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
<Cheatsheet @commands={{commands}} />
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
