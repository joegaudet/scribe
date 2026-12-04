# 0020: The Node server, its store, its search SQL and its indexers

## Status

Accepted (Node server track, 2026-12-03). It adds detail to ADRs 0003, 0010, 0011 and 0013.

## Context

The plan and the ADRs give the shape of the Node server. They do not give these details. The
other servers (Rails, Python, Laravel) copy them, so this ADR writes them down.

## Decision

### Commands and the log

- `record(model, before, after)` takes the model name and two rows. Each row has `id` and
  `version`. `before` is null for a create, and `after` is null for a delete. An update keeps
  only the changed fields, without `id` and `version`. `record()` finds the open command with
  `AsyncLocalStorage`. With no open command, it does nothing.
- The storage interface: `open()` gives a transaction with `append`, `saveReplay`,
  `setGroupState`, `commit` and `rollback`. The reads are `replay`, `historyPage`, `members`,
  `groupState` and `lastWrite`. The host writes its own rows with `transaction.client`.
- The memory store cannot roll back the writes of the host. So, when a write fails, the
  server reverts the recorded changes through the reverters.
- The sequence number is gapless in each scope. The Postgres store keeps the last number in
  `scribe_scopes`, and the row lock of the update keeps it gapless.
- The id of a history entry is its group (a UUID), or `<scope>/<seq>` for a command with no
  group.
- A retry with the same client id and user answers 200 with the first body and the first
  `X-Command-Seq`. The key is the user id and the client id.
- The write wrapper of a host route opens a command only when the request has `X-Command`.
  The scope comes from that header. A status of 400 or more rolls the write back.
- A `Reverter` has `find`, `put` and `remove`. The server chooses each new version: an undo of
  an update or a delete gives the version after it plus one.

### Jobs

- A long command is an async generator: each `yield` is the progress, and the return value is
  the result.
- `jobs: 'background'` (the default) runs it at once in the process. `jobs: 'poll'` moves it
  one step on each GET of the run. A serverless host uses `poll`, because work after the
  answer can stop. The conformance app uses `poll`.
- The runs are in the memory of the process.

### Search SQL (`postgresSearch`)

- `fts`: a tsvector of the searchable fields with the weights A, B, C, D in schema order, and
  the configuration `simple` by default. Each word of the query must match. The last word
  matches as a prefix. With typos on (the default), a word of four or more letters also
  matches when pg_trgm `word_similarity(word, text) >= 0.6`. At 0.5, "Dickens" also matches
  "Moby Dick". The score is `ts_rank_cd` plus `0.01 * word_similarity`.
- A stored tsvector column (`tsvectorColumnSql`) replaces the inline tsvector when the query
  searches all the searchable fields. It is a generated column with a GIN index. Postgres
  updates it on each write, also on a bulk update, so no trigger is necessary.
- `vector`: pgvector cosine distance (`<=>`). The score is `1 - distance`.
- `hybrid`: reciprocal rank fusion of the keyword list and the vector list, `k = 60`, each list
  200 rows deep. `semantic.ratio` (default 0.5) is the weight of the vector list. The total
  and the facets of a hybrid query count the whole filtered set.
- `bm25-paradedb`: each word must match a searchable field with `|||`. A word of four or more
  letters gets `pdb.fuzzy(1)` with typos on, and the last word is a prefix. The score is
  `pdb.score(id)`. The highlights use `ts_headline`, as for `fts`.
- `bm25-lakebase`: the Neon page of `lakebase_text` documents a `lakebase_bm25` index on one
  tsvector column and `column <@> to_bm25query(to_tsvector(cfg, text), 'index')`. It gives no
  prefix or typo matching, so the match is the `fts` match, and the BM25 score orders it. The
  index needs `tsvector` (`tsvectorColumnSql`) and `bm25Index`. Only Neon has the extension, so
  its live test is opt-in (`SCRIBE_LAKEBASE_URL`).
- Facets are `GROUP BY` counts over the matched set, most frequent first.
- Highlights use `ts_headline` with `HighlightAll`, so the parts give the whole text.

### PostgREST

- The package ships `scribe_search(request jsonb) RETURNS jsonb`, and the index config table
  `scribe_search_indexes`. The strategy is `fts`, as above. The function is
  `SECURITY INVOKER`, so row level security applies.
- An unknown index raises SQLSTATE `PT404`, and a refused query raises `PT422`. PostgREST gives
  these as HTTP 404 and 422. The hint `unsupported` marks a missing feature.
- A highlight is the `ts_headline` text with `chr(2)` and `chr(3)` around each match. The
  adapter splits it into parts.

### Indexers

- `defineIndexer({ engine, map, batchSize })` gives `upsert`, `delete` and `reindex`. `reindex`
  is an async generator of the progress, so it is also the `job` of a command.
- Typesense: a JSONL import with `action=upsert`, and a delete by an `id` filter. The import
  answers 200 when a line fails, so the engine checks each line.
- Meilisearch: add or replace, and delete by batch. The engine waits for each task.
- Algolia: a batch of `addObject` (it replaces the record with the same `objectID`), then a
  wait for the task. The batch page does not document the body of `deleteObject`, so a delete
  sends `DELETE /1/indexes/{index}/{objectID}` for each id.
- Elasticsearch and OpenSearch: the `_bulk` API with `index` and `delete` actions. A delete of a
  missing document (404) is not an error.
- Pinecone: the host `embed()` makes the vector. The metadata keeps only strings, numbers,
  booleans and lists of strings, as Pinecone requires.
- Postgres: `tsvectorColumnSql`.

### The conformance runs

- `packages/server/tests/conformance/start.ts` bundles the app with esbuild (already installed)
  and starts it, so no build step is necessary. The bundle goes in `node_modules/.cache`.
- Ports: Express 4100, Fastify 4105, Hono 4106, Next.js 4108, and Postgres 4109. Port 4107 was
  in use on the first machine.

## Consequences

- The Rails, Python and Laravel tracks copy the SQL of `packages/server/src/search/postgres.ts`
  and `packages/postgrest/migrations/0001_scribe_search.sql`.
- No indexer runs against a real engine in this track. The tests use recorded answers.
- The opt-in live runs: `SCRIBE_PG_URL` (pgvector), `SCRIBE_PARADEDB_URL` (ParadeDB),
  `SCRIBE_POSTGREST_URL` with `SCRIBE_PG_URL` (PostgREST), and `SCRIBE_LAKEBASE_URL` (Neon).
