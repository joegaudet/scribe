# Keys and cheatsheet

A command can have key bindings. The palette runs the command when the user presses the keys.
The cheatsheet lists the keys of the commands of the current page.

## Write a binding

A binding is a string of key names that you join with `+`, for example `Mod+Shift+K`.

- `Mod` is the Command key on macOS and iOS. On other systems it is the Control key.
- The other modifiers are `Ctrl`, `Alt` and `Shift`. `Cmd` and `Command` mean the Meta key.
  `Control` means `Ctrl`, and `Option` means `Alt`.
- `Esc` means `Escape`, and `Return` means `Enter`.
- The case does not matter. Scribe changes each binding to one form.
- With `Alt`, Scribe reads the letter from the key code. So `Alt+K` works on macOS, where
  Option changes the letter.

```ts
import { defineCommand } from '@scribe-ts/palette'

export const settings = defineCommand({
  id: 'go.settings',
  title: 'Go to settings',
  section: 'go-to',
  keys: ['Mod+Shift+S'],
  run: () => router.transitionTo('settings'),
})
```

`CommandPalette` listens to `keydown` on the document. A press that matches a command opens
the palette on that command. If the command has steps, the first step shows. If it has none,
the command runs.

## The rules

Each press goes through these rules. They decide which command, if any, runs.

1. A key that the user presses in a text field belongs to the field. A command answers it only
   when the command has `inFields: true`. The fields are `input`, `textarea`, `select` and an
   element with `contenteditable`.
2. A command with a `surface` answers its keys only while that surface holds the focus. See
   [commands](commands.md).
3. A command with `needs` answers only when the context has each key.
4. When two commands have the same binding, the command with more `needs` keys wins.
5. A press does nothing while the palette is open.

## The key that opens the palette

`Mod+K` opens and closes the palette. Use the argument `@openKey` to change it:

```gts
<CommandPalette @palette={{palette}} @openKey='Mod+/' />
```

Inside the palette, the arrow keys move the active item. Enter chooses it. Escape goes one step
back: the previous step, then the command list, then closed. While a command runs, only Escape
works, and it closes the palette. The run continues.

## Show the keys

The list of the palette shows the first binding of each command. The labels depend on the
platform: `⌘ K` on macOS and `Ctrl K` on other systems. The `@mac` argument forces one of the
two. `keyLabels('Mod+K', true)` gives `['⌘', 'K']`.

## The cheatsheet

`<Cheatsheet>` shows the commands that have `keys` and no `surface`. It shows only the commands
that the current page allows. It groups them by section, and it shows the first binding of each
command.

```gts
import { Cheatsheet } from '@scribe-ts/palette'

<template><Cheatsheet @commands={{commands}} /></template>
```

| Argument    | Meaning                                                        |
| ----------- | -------------------------------------------------------------- |
| `@commands` | The commands to list. Required.                                |
| `@contexts` | The context registry. The default is the registry of the page. |
| `@sections` | More sections, as for the palette.                             |
| `@mac`      | `true` for ⌘ labels, `false` for Ctrl labels.                  |

When no command has keys, the cheatsheet shows "No shortcuts on this page".

## Test the cheatsheet

`CheatsheetHarness` gives the section titles and the shortcuts. Each shortcut is the text
`title: keys`.

```gts
import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { Cheatsheet, commandContext } from '@scribe-ts/palette'
import { CheatsheetHarness } from '@scribe-ts/test-support'
import { pin, settings } from './commands.ts'

module('Cheatsheet', function (hooks) {
  setupRenderingTest(hooks)

  test('shows the keys of the commands that the page allows', async function () {
    const commands = [pin, settings]
    await render(
      <template>
        <div {{commandContext note='1'}}></div>
        <Cheatsheet @commands={{commands}} @mac={{false}} />
      </template>,
    )
    const h = new CheatsheetHarness(ember())
    await h.sections.should.eql(['Page', 'Go to'])
    await h.shortcuts.should.eql(['Pin the note: Ctrl P', 'Go to settings: Ctrl Shift S'])
  })
})
```
