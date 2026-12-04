# 0072: Indexers in the Python servers

## Status

Accepted (wave 2, Python track, 2026-12-03). It adds detail to ADR 0020 (the Node indexers).

## Context

The Python servers need the indexers of plan decision 9: a document mapper, upsert and delete
in batches, a reindex task and a job hook. They must not depend on an engine SDK.

## Decision

- **The engines are in `_core/indexers.py`,** with the request shapes of the Node indexers:
  `TypesenseEngine`, `MeilisearchEngine`, `AlgoliaEngine`, `ElasticsearchEngine` (also for
  OpenSearch) and `PineconeEngine` (with the host `embed(text)`).
- **The HTTP client is the standard library** (`urllib.request`). Each engine takes a `send`
  function, so the tests give recorded answers and do not call the network. The fixtures are a
  copy of the Node fixtures.
- **`Indexer(engine, map, batch_size=100, source=None)`** has `upsert`, `delete`, `send` and
  `reindex`. `reindex(source)` is a generator of the progress, so it is also the job of a
  command (ADR 0070). `reindex(indexer, source)` runs it to the end.
- **Postgres has no engine.** `tsvector_column_sql` gives a generated column that Postgres
  keeps up to date (ADR 0020).
- **Django hooks:** `connect(indexer, Model)` uses `post_save` and `post_delete`, and sends
  after the commit (`transaction.on_commit`). `QuerySetSource` reads pages by primary key.
  `manage.py scribe_reindex <name>` runs an indexer of `SCRIBE["INDEXERS"]`.
- **SQLAlchemy hooks (FastAPI):** `watch(indexer, Model, sessionmaker)` maps the rows at each
  flush, sends at the commit, and forgets them at a rollback. The documents are made at the
  flush, because the commit can expire the attributes of a row. `SelectSource` reads pages of a
  select.

## Consequences

- An engine call runs after the commit, in the request. A host that wants it in the
  background calls the indexer from a job.
- No engine runs live in this track. The tests use recorded answers.
