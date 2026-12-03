# 0004: Vector and hybrid search

## Status

Proposed (plan, 2026-12-03).

## Decision

- The host gives an `embed(text): Promise<number[]>` function. Scribe ships no embedder and
  no model key.
- pgvector: the `vector` and `hybrid` strategies of ADR 0003.
- Pinecone: the `@scribe-ts/pinecone` adapter. It works through `baseUrl` (ADR 0002).
- Typesense, Meilisearch and Elasticsearch use their own hybrid modes through an adapter
  option.
- Indexers call `embed()` for each document when the index has a vector field.

## Consequences

- The marketing demo has no paid embedder. It uses a small in-browser model and vectors
  from the same model (ADR 0014).
