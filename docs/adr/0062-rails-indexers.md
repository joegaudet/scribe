# 0062: The Rails indexers

## Status

Accepted (wave 2, Rails track, 2026-12-03). It adds detail to ADR 0020.

## Context

ADR 0020 gives the indexers of the Node server. The Rails engine copies their requests. Some
choices for Rails are not in ADR 0020.

## Decision

- **The indexer.** `Scribe::Indexer.new(engine:, map:, batch_size: 100, source:)` gives
  `upsert(records)`, `delete(ids)` and `reindex(relation)`. Each document gets string keys and
  a string `id`. `reindex` reads the relation with `find_in_batches`. It gives the progress to
  its block, so a job command can call `progress` with it.
- **The engines.** `Scribe::Indexers::Typesense`, `Meilisearch`, `Algolia`, `Elasticsearch`
  (also OpenSearch) and `Pinecone` send the requests of the Node engines. Postgres needs no
  engine: `PostgresIndex.tsvector_column_sql` gives a generated tsvector column.
- **HTTP.** Each engine uses `Net::HTTP` from the standard library. The `http:` option takes
  another transport, so the specs use recorded answers and no network. The gem has no new
  dependency.
- **The hooks.** `Scribe::Indexed` and `scribe_index "books"` add `after_commit` callbacks:
  an upsert after a create or an update, and a delete after a destroy. A rolled back write
  sends nothing. The log does not use callbacks (ADR 0010), but an index can: a bulk update
  needs a reindex.
- **The job and the task.** `Scribe::ReindexJob.perform_later("books")` reindexes from the
  `source` of the indexer. The task `bin/rails scribe:reindex[books]` runs the same job at once.
  The gemspec now includes `lib/**/*.rake`.
- **The callbacks run at once.** A host that wants them in the background can call
  `ReindexJob` or its own job from its model.

## Consequences

- No indexer runs against a real engine in this track. The recorded answers are copies of the
  Node fixtures (`spec/fixtures/indexers`).
- The `after_commit` callbacks call the engine inline. If the engine fails, the caller gets the
  error after the row is committed, and the index is behind until the next save or reindex.
