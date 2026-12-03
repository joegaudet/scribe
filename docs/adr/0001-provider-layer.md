# 0001: Search provider interface and `defineScribe`

## Status

Proposed (plan, 2026-12-03). M1 confirms it.

## Context

Search engines have different APIs. The application must select a provider in configuration
and change it with no change to its components. Meridian solved the same problem for maps
(Meridian ADR 0006).

## Decision

- `@scribe-ts/core` defines one `SearchProvider` interface: `search(index, query)`,
  `multiSearch(requests)`, and a `supports` list (`facets`, `highlight`, `typo`, `geo`,
  `vector`, `hybrid`).
- Each provider is one package that exports a factory.
- `defineScribe({ books: typesense({...}), docs: local({...}) })` gives a plain object that
  the application imports. One application can use more than one provider.
- An adapter calls REST with `fetch`. It does not use the provider SDK, except the in-browser
  engines (Orama, MiniSearch), which are the engine.
- Results are `Hit<T>`: `id`, `document`, `score`, `highlights`, and `raw`.
- `defineIndex<Doc>({ name, facets, sortable })` gives the hit type and the facet names.

## Consequences

- No Ember service is necessary. A test passes the fake provider.
- A feature that the interface does not have is available through `raw` and an adapter
  option only.
