# The search component

`<Search>` from `@scribe-ts/ember` is a search box and its results. It takes a provider and an
index schema, and it yields its parts. Each part uses Joinery components and tokens.

```gts
import { defineIndex } from '@scribe-ts/core'
import { Search } from '@scribe-ts/ember'
import { scribe } from '../scribe.ts'

interface Book {
  id: string
  title: string
  author: string
  genre: string
}

const books = defineIndex<Book>()({
  name: 'books',
  searchable: ['title', 'author'],
  facets: ['genre'],
})

<template>
  <Search @provider={{scribe.books}} @index={{books}} @perPage={{10}} as |s|>
    <s.Input placeholder='Search books' />
    <s.Facets @field='genre' @label='Genre' />
    <s.Error />
    <s.Empty />
    <s.Results as |hit|>
      <s.Hit>
        <s.Highlight @hit={{hit}} @field='title' />
      </s.Hit>
    </s.Results>
    <s.Pagination />
  </Search>
</template>
```

## The parts

| Part           | What it shows                                                               |
| -------------- | --------------------------------------------------------------------------- |
| `s.Input`      | The search box. The search runs 200 ms after the last key (`@debounce`).    |
| `s.Results`    | The list of hits. It yields each hit, with the type of the schema.          |
| `s.Hit`        | One hit in the list.                                                        |
| `s.Highlight`  | One field of a hit, with each matched word in a `<mark>`.                   |
| `s.Facets`     | The values of one facet, with counts. A checked value refines the search.   |
| `s.Pagination` | The page buttons. It shows when there are two pages or more.                |
| `s.Empty`      | The empty state. It shows when the search found nothing.                    |
| `s.Error`      | The error, with a message for each kind, and a "Try again" button.          |
| `s.state`      | The state: `q`, `hits`, `total`, `page`, `status`, `error` and the actions. |

The schema gives the types. `@field` of `s.Facets` must be a facet of the schema, and
`@field` of `s.Highlight` must be a field of the document. A wrong name is a type error.

## The state

While a new request runs, the results keep the last hits and `s.state.status` is `loading`.
A new request aborts the old request. When the component is destroyed, the last request
stops.

`<Search>` reads its arguments once. To change the provider, the index or `@filter`, render a
new `<Search>`.

## Tests

`@scribe-ts/test-support` has a harness for each part. Use `SearchHarness` and the
`@harnessed-ts/should` matchers:

```ts
const search = new SearchHarness(ember())
await search.input.type('Earthsea')
await search.results.texts.should.eql(['A Wizard of Earthsea'])
await search.facets('Genre').toggle('fantasy')
await search.pagination.should.be.absent()
```

`settled()` waits for the debounce and the request, so a test needs no timer.
