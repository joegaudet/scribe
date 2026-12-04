# 0017: Contract additions before the tracks

## Status

Accepted (2026-12-03, step 1 of `docs/progress.md`).

## Context

Seven tracks start at the same time. Each open question in a contract lets two tracks give
different answers. These decisions close the questions before the contracts are frozen.

## Decision

- **The `text` feature.** `FEATURES` has `text`: typed words, and an empty query that gives
  all documents. A vector-only provider (Pinecone) does not have it. Each keyword case of the
  search suite needs `text`. The filter, facet, sort and page cases also need `text`, because
  they browse with an empty query.
- **A test embedder.** `embedText()` of `@scribe-ts/conformance` hashes words into 64
  dimensions (FNV-1a) and L2-normalizes the vector. So cosine, dot product and euclidean
  distance give the same order. Each book has an `embedding`, and `BOOKS_SCHEMA.vector` names
  it. The vector cases send `semantic.vector`, so no provider needs `embed()` in the suite.
- **A shared fixture.** `packages/conformance/fixtures/books.json` has the books and the
  schema. The servers in Ruby, Python and PHP read it. A unit test keeps it equal to `BOOKS`.
- **The fake provider** has vector search (cosine). A query with typed words and a given
  vector is hybrid, and the fake does not have hybrid.
- **The search endpoint cases.** The suite runs `searchCases()` through `endpointProvider()`,
  a `SearchProvider` on `POST /search-results`. Three more cases check the order and the ids
  of the results, a 404 with a pointer, and a 422 for an unknown field. A server entry with
  `search: { features }` runs them.
- **The token cases.** The suite decodes each token and checks its signature with the key of
  the conformance app. A server entry with `tokens: true` runs them. `docs/protocol.md` gives
  the format of each token and the filter syntax.
- **One file for each track.** `servers.d/<name>.json` replaces `servers.json`. A file in
  `suite/providers.d/` gives one search provider (`ProviderEntry`). It runs only when each
  variable of its `requires` is set. The provider folder is in `suite/`, so the tools
  typecheck and lint it.
- **No skipped tests.** The suites do not register a case for a feature that a provider or a
  server does not have. They do not skip it.
- **No new dependency for WarpDrive or Next.js.** `pushHits(store, type)` takes a store with
  a `push()` method. The Next.js adapter uses the Web `Request` and `Response` of route
  handlers. So the tracks need no new npm package. `pg` and `@types/pg` are at the root.

## Consequences

- The language tracks add `search` and `tokens` to their server entry in a second wave.
- A change to these contracts goes through the integration branch only.
