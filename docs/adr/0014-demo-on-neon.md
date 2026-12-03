# 0014: The marketing demo runs on a free Neon project

## Status

Proposed (plan, 2026-12-03). M12 confirms it.

## Context

The user gave a free Neon server for the marketing site. A free Neon project cannot run
Typesense, Meilisearch, Algolia, Elasticsearch or Pinecone.

## Decision

- One Neon project in `aws-us-east-2`. Neon Functions run in that region.
- Postgres has the demo data set, pgvector and `lakebase_text`.
- The Data API serves the RPC search functions for the `postgrest` adapter. CORS allows
  `https://joegaudet.com`.
- One Neon Function runs the Node command server (Hono) and the Postgres search endpoint.
- Live providers on the page: in-browser, Postgres endpoint, PostgREST and pgvector.
- The other providers replay recorded responses. The page labels them "recorded".
- Query embeddings come from a small in-browser model. The data set has vectors from the same
  model.
- A scheduled Function Trigger resets the demo log each night.

## Consequences

- The site stays static on GitHub Pages.
