# 0041: Choices in the Ember search parts

## Status

Accepted (Search UI track, 2026-12-03).

## Context

ADR 0006 gives `<Search>`, its parts and the search resource. It leaves some details open.

## Decision

- **One state class.** `SearchState` has the query, the page, the facet refinements, the
  last result and the error. `searchResource(parent, options)` makes one and destroys it with
  its parent. `<Search>` makes one and binds each yielded part to it. Each part also works
  alone with `@state`.
- **Arguments are read once.** `<Search>` reads its arguments when it starts. To change the
  provider, the index or the host filter, render a new `<Search>`.
- **Test waiters.** The state calls `hooks.begin()` and `hooks.end()` around each debounce and
  request. `searchResource` connects them to `@ember/test-waiters`, so `settled()` waits for
  the search. The Vitest tests of the state give no hooks, because `@ember/test-waiters` does
  not load outside Ember.
- **`onChange`** runs only for a change by the user (`setQuery`, `setPage`, `toggle`). The
  first search comes from the arguments, so it does not call `onChange`. A call during render
  would write to the query params that the template reads, and Ember refuses that.
- **Errors.** An error that is not a `SearchError` becomes a `network` `SearchError`. An
  aborted request never sets the error.
- **Facets.** A checked value adds an `in` filter for its field. The counts come from the
  filtered set. So a checked facet shows only its checked values. A disjunctive count needs
  one more query for each refined field, and is not in this version.
- **Pagination** uses buttons (`@as="button"`), not links, because the page is in the state.
  The URL helper links the state to the URL.
- **`searchQueryParams()`** uses three query params: `q`, `page` and `refine`. `refine` is the
  refinements as JSON. A default value is left out. A value that is not valid gives the
  default.
- **`pushHits(store, type)`** gives a function for `@onResult`. It pushes each hit as a
  JSON:API resource: the document without `id` is the `attributes`.
- **Loading story.** `render()` of the story tests waits for each search. So the loading
  story uses a slow fake provider (800 ms), and its test audits the final state.
- **The story data** is in `test-app/tests/search/books.ts`. ESLint lets only a file in
  `tests/` import `@scribe-ts/test-support`.

## Consequences

- A host that needs disjunctive facets or new arguments renders a new `<Search>` or uses
  `searchResource` with its own markup.
