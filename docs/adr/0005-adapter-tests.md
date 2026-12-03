# 0005: Conformance suites, fixtures and real engines

## Status

Proposed (plan, 2026-12-03).

## Decision

- `@scribe-ts/conformance` has a search suite: one data set, one list of queries, and the
  expected hits, facets and highlights for each.
- Unit tests run each adapter on recorded fixtures. No unit test calls the network.
- CI runs the same suite against Typesense, Meilisearch, Elasticsearch, OpenSearch,
  Postgres with pgvector, and ParadeDB, in Docker.
- Algolia and Pinecone use fixtures only. Their live tests are opt-in with a key.
- Ranking differs between engines. The suite checks the set of top hits and their order
  only where the engines agree. Each check names its tolerance.

## Consequences

- A new adapter is done when it passes the suite on fixtures and, if it has a Docker image,
  on the real engine.
