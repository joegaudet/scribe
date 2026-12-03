# 0071: Search on Postgres in the Python servers

## Status

Accepted (wave 2, Python track, 2026-12-03). It adds detail to ADRs 0003, 0020 and 0070.

## Context

The Python servers serve `POST /search-results` with the SQL of the Node server
(`packages/server/src/search/postgres.ts`). Django and FastAPI run SQL in different ways.

## Decision

- **The SQL is in `_core/search.py`.** Both packages have the same copy (ADR 0070). Each stack
  gives `execute(sql, params)`. Django uses the cursor of the default database. FastAPI uses
  the connection of the session.
- **Named parameters.** The SQL uses `%(p1)s`, `%(p2)s` (psycopg). The Node SQL adds
  parameters in a different order from their place in the text, so positional `%s` cannot
  work.
- **The document is `to_jsonb(t)::text`,** and the core reads the JSON. The two stacks give
  `jsonb` in different Python types, so text is the same on both.
- **The strategies are `fts`, `vector` and `hybrid`.** `bm25-paradedb` and `bm25-lakebase` are
  not in this port. A `SearchIndex` with another strategy is a `ValueError`.
- **psycopg is not a dependency of the wheels.** The host has a Postgres driver already. The
  packages have `psycopg[binary]` in their dev group only.
- **The conformance app on Postgres** is a second server entry (`django-postgres`, port 4112;
  `fastapi-postgres`, port 4113). The entry sets the database. The SQLite entry stays as it
  is, so the two entries never share a database. The reset loads `books` again on Postgres.
- **Tests that need Postgres** are in files that `conftest.py` collects only when
  `SCRIBE_DJANGO_PG_URL` is set. They use the table `books_pytest`.

## Consequences

- A change to the search SQL in Node is a change to `_core/search.py` too.
- The Django search runs on the `default` database only.
