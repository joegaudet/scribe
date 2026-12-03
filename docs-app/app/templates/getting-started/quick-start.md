# Quick start

This page builds a small book app with a search box and a command palette. It uses the
in-browser index, so it needs no server.

## Define the provider and the index

`defineIndex` gives the type of a document and the names of the facets. `local` is a search
provider that keeps the documents in the browser.

```ts
import { defineIndex, defineScribe } from '@scribe-ts/core'
import { local } from '@scribe-ts/local'

export interface Book {
  id: string
  title: string
  author: string
  genre: string
}

export const books = defineIndex<Book>()({
  name: 'books',
  searchable: ['title', 'author'],
  facets: ['genre'],
})

export const BOOKS: Book[] = [
  { id: '1', title: 'A Wizard of Earthsea', author: 'Ursula K. Le Guin', genre: 'fantasy' },
  { id: '2', title: 'Dune', author: 'Frank Herbert', genre: 'science-fiction' },
  { id: '3', title: 'Dracula', author: 'Bram Stoker', genre: 'horror' },
]

export const scribe = defineScribe({
  books: local({ engine: 'orama', indexes: { books: { schema: books, docs: BOOKS } } }),
})
```

## Add the search box

`<Search>` yields its parts. See [the search component](../search/search-component.md).

```gts
import { Search } from '@scribe-ts/ember'
import { books, scribe } from './scribe.ts'

<template>
  <Search @provider={{scribe.books}} @index={{books}} as |s|>
    <s.Input placeholder='Search books' />
    <s.Empty />
    <s.Results as |hit|>
      <s.Hit><s.Highlight @hit={{hit}} @field='title' /></s.Hit>
    </s.Results>
  </Search>
</template>
```

## Add the palette

A command comes from `defineCommand` of `@scribe-ts/palette`. The `needs` key makes the command
show only when the page gives a `book`. The modifier `commandContext` gives that value.

```gts
import { CommandPalette, PaletteMachine, commandContext, defineCommand } from '@scribe-ts/palette'
import { books, scribe } from './scribe.ts'

const pin = defineCommand({
  id: 'book.pin',
  title: 'Pin the book',
  keys: ['Mod+P'],
  needs: ['book'],
  run: ({ context }) => library.pin(context['book']),
})

const palette = new PaletteMachine({
  commands: [pin],
  search: {
    provider: scribe.books,
    index: 'books',
    onSelect: hit => router.transitionTo('book', hit.id),
  },
})

<template>
  <CommandPalette @palette={{palette}} />
  <article {{commandContext book=@book.id}}>…</article>
</template>
```

`Mod+K` opens the palette. `Mod` is the Command key on macOS and the Control key on other
systems. The palette shows the Search section when the user types text.

## Test the app

Use the harnesses of `@scribe-ts/test-support` and the `should` matchers of
`@harnessed-ts/should`. A test gives a `FakeSearchProvider` to the same components.

```gts
import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { Search } from '@scribe-ts/ember'
import { CommandPalette, PaletteMachine, defineCommand } from '@scribe-ts/palette'
import { FakeSearchProvider, PaletteHarness, SearchHarness } from '@scribe-ts/test-support'
import { BOOKS, books } from './scribe.ts'

module('Quick start', function (hooks) {
  setupRenderingTest(hooks)

  test('the search box finds a book', async function () {
    const provider = new FakeSearchProvider({
      books: { schema: books, docs: BOOKS },
    })
    await render(
      <template>
        <Search @provider={{provider}} @index={{books}} as |s|>
          <s.Input />
          <s.Results as |hit|><s.Hit><s.Highlight @hit={{hit}} @field='title' /></s.Hit></s.Results>
        </Search>
      </template>,
    )
    const search = new SearchHarness(ember())
    await search.input.type('Earthsea')
    await search.results.texts.should.eql(['A Wizard of Earthsea'])
  })

  test('the palette finds a command', async function () {
    const hello = defineCommand({ id: 'hello', title: 'Say hello', run: () => 'hello' })
    const palette = new PaletteMachine({ commands: [hello] })
    await render(<template><CommandPalette @palette={{palette}} /></template>)
    palette.open()
    const h = new PaletteHarness(ember())
    await h.type('hel')
    await h.labels.should.eql(['Say hello'])
  })
})
```

## The next steps

- Choose a [provider](../search/providers.md) for a real search engine.
- Write more [commands](../palette/commands.md).
- Add a [command server](../servers/protocol.md) to keep a log and to give undo.
