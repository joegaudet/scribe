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

## Result (M12 and M13, 2026-12-03)

- The project is `scribe-demo` (`cool-bonus-12718090`) in the free Neon organization that
  Vercel manages for the maintainer's personal account, in `aws-us-east-2`, on Postgres 18.
  The Vercel Neon integration made it, because Neon does not let the CLI make a project in
  an organization that Vercel manages. The data is 212 public-domain books from the Project
  Gutenberg catalog (Gutendex), with `all-MiniLM-L6-v2` vectors.
- The Data API refuses a request with no JWT (it answers 401 `PGRST302`). The "Manage" page
  of the Neon docs was wrong for this case. The Function signs short ES256 tokens with no
  `role` claim (`/demo/data-api-token`), and the Data API checks them with the JWKS of the
  Function as a custom provider. So the page needs no Neon Auth SDK.
- `bm25-lakebase` works on Neon: the hybrid index of the demo uses it, and the search suite
  passes 16 of 16 cases on Neon (`SCRIBE_LAKEBASE_URL`).
- The page does not replay recorded answers of the hosted engines. A replay can answer only
  the recorded queries, so a visitor who types other words gets nothing. The page has four
  live providers on the same books (Postgres hybrid, Postgres full text, the Data API, in the
  browser), and code samples for the other providers.
- Semantic search embeds the query in the browser with transformers.js 3.8.1 from jsDelivr.
  The model loads only when the visitor turns on "Search by meaning".
