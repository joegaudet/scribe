# Commands

A command is one action of the palette. You define it in a module, with `defineCommand`. The
palette lists the commands that the current page allows.

`@scribe-ts/palette` and `@scribe-ts/server` each export a function with the name
`defineCommand`. They are not the same. This page uses the one of `@scribe-ts/palette`, which
runs in the browser. [The Node server page](../servers/node.md) uses the other one.

## Define a command

```ts
import { defineCommand } from '@scribe-ts/palette'

export const pin = defineCommand({
  id: 'note.pin',
  title: 'Pin the note',
  aliases: ['favorite'],
  keys: ['Mod+P'],
  needs: ['note'],
  run: ({ context }) => notes.pin(context['note']),
  undo: (_result, { context }) => notes.unpin(context['note']),
})
```

`defineCommand` checks that the `id` starts with a letter and has only letters, digits, dots,
hyphens and underscores. It returns a frozen copy of the command.

| Field      | Meaning                                                                                 |
| ---------- | --------------------------------------------------------------------------------------- |
| `id`       | The identity of the command. Required.                                                  |
| `title`    | The text in the list. Required.                                                         |
| `section`  | The id of the section. The default is `app`, or `page` when the command has `needs`.    |
| `aliases`  | Extra words that the scorer matches.                                                    |
| `keys`     | Key bindings. See [keys and cheatsheet](keys-and-cheatsheet.md).                        |
| `needs`    | The context keys that the command needs.                                                |
| `surface`  | The command answers its keys only while this surface holds the focus.                   |
| `inFields` | The keys also work in a text field.                                                     |
| `steps`    | The arguments that the palette asks for. See [steps and preview](steps-and-preview.md). |
| `run`      | Does the work. Required.                                                                |
| `undo`     | Reverts the run. See [undo and history](undo-and-history.md).                           |
| `allowed`  | A function of the context. `false` hides the command.                                   |

## What `run` gets

`run` gets one object:

- `args`: the chosen value of each step, by step name. The values are strings.
- `context`: the context values of the page.
- `signal`: an `AbortSignal`. It aborts when the user closes the palette.
- `progress(value)`: shows the progress of a long run, from 0 to 1.
- `group`: a UUID for the user action.
- `logged(entry)`: tells the palette that the server log has the run.

The return value goes to `undo()` and to the `onResult` option of the palette.

## Give context from the DOM

A command with `needs` shows only when the context has each key. The modifier `commandContext`
gives context values while its element is in the DOM. Import it from `@scribe-ts/palette`.

```gts
import { commandContext } from '@scribe-ts/palette'

<template>
  <article {{commandContext note=@note.id}}>
    <h2>{{@note.title}}</h2>
  </article>
</template>
```

The values are strings. A value that is `null` or `undefined` is not set. When two elements
give the same key, the element that is deeper in the DOM wins.

An element with `surface` gives its values and its surface name only while it holds the focus:

```gts
<div {{commandContext surface='editor' note=@note.id}}>…</div>
```

A command with `surface: 'editor'` answers its keys only while the focus is inside that element.

## Sections

The palette groups the list in sections. A lower rank comes first.

| Id       | Title  | Rank |
| -------- | ------ | ---- |
| `recent` | Recent | 0    |
| `page`   | Page   | 10   |
| `go-to`  | Go to  | 20   |
| `search` | Search | 30   |
| `app`    | App    | 40   |

With no text, the palette shows the recent commands first. With text, it ranks the commands
with a fuzzy scorer, and then adds the hits of the Search section. A title match is better
than an alias match, and a recent command gets a higher score.

Add sections, or change a title or a rank, with the `sections` option. A section with a known
`id` replaces the built-in section.

```ts
import { PaletteMachine, type Section } from '@scribe-ts/palette'

const sections: Section[] = [{ id: 'billing', title: 'Billing', rank: 25 }]

const palette = new PaletteMachine({ commands: [pin], sections })
```

A command with a `section` that no section list has still shows. Its title is its id, and it
comes after the known sections.

## Recents and the Search section

`Recents` keeps the ids of the commands that the user ran last, newest first. The default limit
is 5. Give a `storageKey` to keep them in `localStorage`.

```ts
import { PaletteMachine, Recents } from '@scribe-ts/palette'

const palette = new PaletteMachine({
  commands: [pin],
  recents: new Recents({ storageKey: 'palette-recents' }),
  search: {
    provider: scribe.books,
    index: 'books',
    onSelect: hit => router.transitionTo('book', hit.id),
  },
})
```

The Search section runs a search for the typed text, 150 ms after the last key. The option
`debounce` changes this wait. The option `perPage` of `search` is 5 by default.

## Test a command

```gts
import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render, settled } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { CommandPalette, PaletteMachine } from '@scribe-ts/palette'
import { PaletteHarness } from '@scribe-ts/test-support'
import { pin } from './commands.ts'

module('Commands', function (hooks) {
  setupRenderingTest(hooks)

  test('a command that needs a note shows only with a note', async function () {
    const palette = new PaletteMachine({ commands: [pin] })
    await render(<template><CommandPalette @palette={{palette}} /></template>)
    const h = new PaletteHarness(ember())
    palette.open()
    await settled()
    await h.labels.should.eql([])
    palette.close()
    palette.open({ values: { note: '1' }, surfaces: [] })
    await settled()
    await h.sections.should.eql(['Page'])
    await h.labels.should.eql(['Pin the note'])
  })
})
```
