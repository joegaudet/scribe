# 0006: One yielding `<Search>` and a headless resource

## Status

Proposed (plan, 2026-12-03).

## Decision

- `<Search @provider @index as |s|>` yields `s.Input`, `s.Results`, `s.Hit`, `s.Highlight`,
  `s.Facets`, `s.Pagination`, `s.Empty`, `s.Error` and the state.
- A search resource (`searchResource(...)`) has the same behavior with no markup.
- The resource debounces input, cancels old requests and keeps the last results while a new
  request runs.
- The parts use Joinery components and tokens.
- An optional `searchQueryParams()` helper links query, filters and page to query params.
- An optional `pushHits(store, type)` helper pushes hits into the WarpDrive store.

## Consequences

- Each part has a harness and Jig stories (plan, quality bar).
