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

- Data API access: the Neon docs do not agree. "Manage Data API" says that a request with no
  `Authorization` header uses the `anonymous` role. "Access control" says that anonymous
  access uses a JWT from Neon Auth anonymous sign-in. M12 tries the request with no header
  first. If it fails, the page uses anonymous sign-in. If both fail, `postgrest` is
  "recorded" too.
- The `anonymous` role gets `EXECUTE` on the search RPC functions only. It gets no table
  access.
- Each visitor gets a history scope of their own, so visitors do not see the undo lists of
  other visitors.
- The Function has a rate limit on writes.
- Before M12 creates the project, it runs `list_organizations`. The account had no projects
  on 2026-12-03.

## Consequences

- The site stays static on GitHub Pages.
