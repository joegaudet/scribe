# Steps and preview

A command can ask for arguments before it runs. Each argument is a step: the user chooses one
option from a list. A step can also show a preview of the active option.

## Define a step

A step has a `name`, a `title` and `options`. `run` gets the chosen value in `args`, under the
`name`.

```ts
import { defineCommand, type OptionLoader } from '@scribe-ts/palette'

const COLORS = [
  { name: 'Amber', hex: '#ffbf00' },
  { name: 'Blue', hex: '#0000ff' },
  { name: 'Coral', hex: '#ff7f50' },
  { name: 'Denim', hex: '#1560bd' },
]

// Two colors on each page. The cursor is the index of the first color of the page.
const colors: OptionLoader = async (q, { cursor }) => {
  const all = COLORS.filter(color => color.name.toLowerCase().includes(q.toLowerCase()))
  const start = Number(cursor ?? 0)
  return {
    options: all.slice(start, start + 2).map(color => ({
      label: color.name,
      value: color.name.toLowerCase(),
      kind: 'Color',
      preview: { name: color.name, hex: color.hex },
    })),
    next: start + 2 < all.length ? String(start + 2) : null,
  }
}

export const paint = defineCommand({
  id: 'label.color',
  title: 'Choose a label color',
  aliases: ['paint'],
  steps: [{ name: 'color', title: 'Choose a color', options: colors, preview: true }],
  run: ({ args }) => labels.setColor(args['color']),
})
```

A loader gets the typed text and a page object with `cursor` (`null` for the first page) and
`signal`. It gives `options` and `next`: the cursor of the next page, or `null` on the last page.

An option has a `label` and a `value`, and can have a `description`, a short `kind` label and
`preview` data.

## Take the options from a search provider

Give a search provider in place of a function. The palette searches the index for the typed
text.

```ts
export const readBook = defineCommand({
  id: 'book.read',
  title: 'Read a book',
  steps: [
    {
      name: 'book',
      title: 'Choose a book',
      options: { search: scribe.books, index: 'books', perPage: 10 },
    },
  ],
  run: ({ args }) => router.transitionTo('book', args['book']),
})
```

By default, the option label is the `title` of the document, else its `name`, else its id. The
value is the hit id, and the preview is a copy of the document. Use `toOption` to make options
in another way. The default `perPage` is 20.

## Several steps

The palette shows the steps in order, and runs the command after the last step.

- Enter on an option goes to the next step, or runs the command.
- Escape goes back one step, or from the first step to the command list.
- Typed text filters the options of the current step.
- The "Show more" button loads the next page of options.

The palette states are `closed`, `commands`, `loading`, `ready`, `loading-more` and `running`.
The `data-state` attribute of the palette shows the state.

## The preview pane

A step with `preview: true` shows a pane next to the list, with the `preview` object of the
active option. The pane follows the arrow keys. A value that is not text shows as JSON.

## Test a step

`PaletteHarness` has `stepTitle`, `labels`, `choose` and `showMore`. `h.preview` is the harness
of the preview pane. Its `fields` are `name: value` strings.

```gts
import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { CommandPalette, PaletteMachine } from '@scribe-ts/palette'
import { PaletteHarness } from '@scribe-ts/test-support'
import { paint } from './commands.ts'

module('Steps', function (hooks) {
  setupRenderingTest(hooks)

  test('a step shows pages of options and a preview', async function () {
    const palette = new PaletteMachine({ commands: [paint] })
    await render(<template><CommandPalette @palette={{palette}} /></template>)
    palette.open()
    const h = new PaletteHarness(ember())
    await h.choose('Choose a label color')
    await h.state.should.equal('ready')
    await h.stepTitle.should.equal('Choose a label color › Choose a color')
    await h.labels.should.eql(['Amber', 'Blue'])
    await h.preview.fields.should.eql(['name: Amber', 'hex: #ffbf00'])
    await h.press('ArrowDown')
    await h.preview.fields.should.eql(['name: Blue', 'hex: #0000ff'])
    await h.showMore()
    await h.labels.should.eql(['Amber', 'Blue', 'Coral', 'Denim'])
  })

  test('Escape goes back to the command list', async function () {
    const palette = new PaletteMachine({ commands: [paint] })
    await render(<template><CommandPalette @palette={{palette}} /></template>)
    palette.open()
    const h = new PaletteHarness(ember())
    await h.choose('Choose a label color')
    await h.press('Escape')
    await h.state.should.equal('commands')
    await h.press('Escape')
    await h.should.be.absent()
  })
})
```
