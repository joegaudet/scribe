# 0002: Scoped keys from the server, and a `baseUrl` proxy

## Status

Proposed (plan, 2026-12-03).

## Context

A search key in the browser is public. Algolia secured API keys, Typesense scoped keys and
Meilisearch tenant tokens let a server put filters into a key, so a user can only find
records that the user may see.

## Decision

- Each server package mints scoped keys. The host policy gives the filters for the user.
- The client gets a key from a token route and refreshes it before it expires.
- Every adapter also accepts a `baseUrl`. Then it sends the same request to the host proxy
  and adds no key (Meridian ADR 0007).
- Elasticsearch, OpenSearch and Pinecone have no safe browser keys. Their adapters work
  through `baseUrl` only, and the guide says so.

## Consequences

- Security filters live on the server, not in the client query.
- The token route is part of the command conformance suite.
