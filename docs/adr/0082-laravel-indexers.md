# 0082: The Laravel indexers

## Status

Accepted (M11 wave 2, 2026-12-03). It adds detail to ADR 0020 (the indexers of the Node server).

## Decision

- **The shape** is the shape of `defineIndexer` of the Node server: an `Engine` with `upsert`
  and `delete`, and an `Indexer` with a model class, a `map` closure and a batch size.
- **Model hooks.** `Scribe::indexer()` adds `saved` and `deleted` listeners to the model, with
  closures. A Laravel observer class comes from the container, so it cannot hold the indexer.
  Each listener does its work in `afterCommit()` of the model connection, so a rolled back
  write does not change the index. The command log does not use these hooks (ADR 0010).
- **Reindex.** `reindex()` reads the model with `chunkById()` and gives the progress to a
  closure. A queued job of a command uses the closure as its job hook. `scribe:reindex` runs
  `reindex()` for one indexer or for each indexer.
- **HTTP.** The engines use the Laravel HTTP client (`Http`), not an engine SDK. The tests use
  `Http::fake()` with the recorded answers of the Node server (`tests/fixtures/indexers`).
- **The engines** copy the requests of the Node engines: the Typesense JSONL import, the
  Meilisearch tasks, the Algolia batch and tasks, the Elasticsearch and OpenSearch `_bulk` API,
  and the Pinecone upsert with the host `embed` closure. The doc URLs are at the top of each
  file.
- **Postgres** needs no engine: `SearchIndex::tsvectorColumnSql()` adds a generated column.

## Consequences

- The model hooks do not see bulk writes of the query builder (`Book::query()->update()`).
  The host runs `scribe:reindex` after a bulk write.
- The engine requests run in the request of the write. A host that wants them on a queue
  calls `upsert()` and `delete()` from its own queued jobs.
