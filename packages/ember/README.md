# @scribe-ts/ember

Scribe for Ember: the `<Search>` component and its parts, the search resource, the URL helper
and the WarpDrive helper.

Part of [Scribe](https://ember-workbench.dev/scribe/). Not released yet.

```gts
import { defineIndex } from '@scribe-ts/core'
import { Search } from '@scribe-ts/ember'

const books = defineIndex<Book>()({ name: 'books', searchable: ['title'], facets: ['genre'] })

<template>
  <Search @provider={{scribe.books}} @index={{books}} @perPage={{10}} as |s|>
    <s.Input placeholder='Search books' />
    <s.Facets @field='genre' @label='Genre' />
    <s.Error />
    <s.Empty />
    <s.Results as |hit|>
      <s.Hit><s.Highlight @hit={{hit}} @field='title' /></s.Hit>
    </s.Results>
    <s.Pagination />
  </Search>
</template>
```

- `s.state` is the `SearchState`: `q`, `page`, `hits`, `total`, `pageCount`, `facets`,
  `status` (`loading`, `ready` or `error`), `error`, and `setQuery`, `setPage`, `toggle` and
  `retry`.
- `searchResource(parent, options)` gives the same state with no markup.
- `searchQueryParams()` links the query, the page and the refinements to query params.
- `pushHits(store, type)` gives a function for `@onResult` that pushes the hits into a store.
- The harnesses of the parts are in `@scribe-ts/test-support` (`SearchHarness` and the others).

ADR 0006 and ADR 0041 give the decisions.
