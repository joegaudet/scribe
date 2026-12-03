# 0003: Postgres search strategies and two Postgres adapters

## Status

Proposed (plan, 2026-12-03). M7 confirms it.

## Context

Many applications have no search engine, only Postgres. The user chose tsvector with
pg_trgm, ParadeDB `pg_search` BM25 and pgvector hybrid search. On 2026-12-03, Neon lists
`pg_search` as unavailable. Neon has its own BM25 extension, `lakebase_text`.

## Decision

- One SQL strategy for each ranking method: `fts` (tsvector, `ts_rank_cd`, pg_trgm for typo
  tolerance), `bm25-paradedb`, `bm25-lakebase`, and `vector` (pgvector).
- `hybrid` mixes one keyword strategy and `vector` with reciprocal rank fusion.
- Facets are `GROUP BY` counts over the filtered set. Highlights use `ts_headline`.
- The `postgres` adapter calls the Scribe server search endpoint. The server packages run the
  SQL.
- The `postgrest` adapter calls RPC functions through PostgREST (Neon Data API, Supabase).
  The package ships these SQL functions as a migration.
- `bm25-lakebase` was not one of the user's choices. I added it so that the Neon demo can
  show BM25.

## Consequences

- CI tests `bm25-paradedb` in a ParadeDB Docker image. `bm25-lakebase` has an opt-in live
  test against Neon only.
