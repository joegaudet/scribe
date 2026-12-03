# 0061: The Rails search endpoint on Postgres

## Status

Accepted (wave 2, Rails track, 2026-12-03). It adds detail to ADRs 0003, 0004 and 0020.

## Context

ADR 0020 gives the search SQL of the Node server. The Rails engine copies it. Some choices for
Rails are not in ADR 0020.

## Decision

- **The index.** `Scribe::Search::PostgresIndex` holds the table, the strategy, the schema and a
  `connection` proc. The default proc gives the connection of `ActiveRecord::Base`. The
  strategies are `fts`, `vector` and `hybrid`, with the SQL of
  `packages/server/src/search/postgres.ts`. The engine does not have `bm25-paradedb` or
  `bm25-lakebase` yet.
- **The config.** `config.search` maps an index name to `{ index:, allowed:, filter: }`. Any
  object with `schema` and `search(query)` can be the `index`.
- **The checks.** The controller checks each search before it runs one. The checks and their
  JSON pointers are those of the Node server. The SQL builder does not check field names
  again: the policy filter of the host can name a column that is not in the schema (for
  example `owner`). The builder quotes each name.
- **Parameters.** `in` and `nin` give one parameter for each value (`IN ($1, $2)`). A Ruby
  array is not a safe single bind through Active Record. An empty `in` is `false`, and an
  empty `nin` is `true`.
- **Errors.** A `Scribe::Search::Error` of the kind `unsupported` gives 422 `unsupported`.
  Another search error, or an SQL error, gives 422 `invalid-arguments`, as in the Node server.
- **The `pg` gem.** It is a development dependency only. The host app gives its own adapter.
- **The conformance app.** `SCRIBE_DUMMY_PG=1` (servers.d/rails-postgres.json) moves the app
  to `SCRIBE_RAILS_PG_URL`. At boot, the app drops its tables and creates them again. Each
  reset loads `books` from `packages/conformance/fixtures/books.json`. The SQLite entry does
  not change, so CI without Postgres still runs the command cases.
- **Specs.** The SQL builder specs need no database. The specs with the tag `postgres` run only
  when `SCRIBE_RAILS_PG_URL` is set. They use their own table, `scribe_spec_books`.

## Consequences

- The Postgres conformance app drops every table of its database at boot. Give it a database
  of its own.
