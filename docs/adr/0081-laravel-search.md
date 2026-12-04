# 0081: The Laravel search endpoint on Postgres

## Status

Accepted (M11 wave 2, 2026-12-03). It adds detail to ADR 0003, 0020 and 0080.

## Context

The Laravel server copies the search SQL of the Node server (`packages/server/src/search/postgres.ts`).
Laravel runs SQL through PDO. PDO has no `$1` placeholders, and it cannot bind a list.

## Decision

- **Strategies.** `fts`, `vector` and `hybrid`. The BM25 strategies of ADR 0003 are not in the
  Laravel server. A `SearchIndex` with another strategy is an error at boot.
- **Named placeholders.** `Params::p()` gives `:p1`, `:p2`, and so on. So the order of the
  bindings is free. A statement that uses a part two times (the score in `SELECT` and
  `ORDER BY`, the filter in the two lists of `hybrid`) builds the part again, with new names,
  because PDO without emulation does not accept one name two times.
- **Casts** use `CAST(:p1 AS vector)`, not `:p1::vector`.
- **Lists.** `in` gives `IN (:p1, :p2)`. An empty `in` is `false`, and an empty `nin` is `true`.
- **Booleans** bind as `'true'` and `'false'`. PDO sends `false` as an empty string.
- **The language** of an index is a SQL literal. `SearchIndex` accepts only a plain lower-case
  identifier for it, and for each table and column name.
- **Checks before SQL.** The controller checks each search of the body (404 with the pointer,
  403, 422) before the first statement runs. A database error of a search gives 422
  `invalid-arguments`, with no SQL text in the answer.
- **The index config** has the policy hooks: a closure `allowed`, a Gate `ability` (its argument
  is the index name) and a `filter` closure. It has a `connection`, so the search tables can be
  on another connection than the log.
- **The conformance app on Postgres.** `SCRIBE_LARAVEL_DB=pgsql` in the `env` of
  `servers.d/laravel-postgres.json` puts the app on `SCRIBE_LARAVEL_PG_URL`, port 4114. The
  presence of the URL alone does not switch, so the SQLite entry stays on SQLite when the URL is
  set. On Postgres, `migrate.php` runs `migrate:fresh`, and the reset makes the `books` table
  again from `packages/conformance/fixtures/books.json` and moves the `notes` sequence.
- **Pest.** The Postgres tests are in an `if (getenv('SCRIBE_LARAVEL_PG_URL') !== false)` block.
  Without the variable, Pest does not register them. They use a second connection `pgsql` and
  the table `books_pest`. The log stays on in-memory SQLite.
- **Run ids.** `GET /command-runs/{id}` answers 404 with no query when the id is not a UUID.
  Postgres refuses a string that is not a UUID in a `uuid` column.

## Consequences

- The conformance `books` index has no policy filter, because the books have no owner. The Pest
  tests check the policy filter.
- The facets and the total of a `hybrid` query count the whole filtered set, as in the Node server.
