# Scribe progress

Update this file at the end of each step. A new session starts here.

## State on 2026-12-03

- Integration branch: `feat/joe/scribe-v1`. `main` has only the plan.
- M0 is done: the scaffold, the gate (11 steps), `docs/protocol.md`, `@scribe-ts/protocol`,
  the search contract in `@scribe-ts/core`, the fake command server, the fake search provider,
  and the two conformance suites (26 command cases, 16 search cases). All pass.
- The search endpoint (`POST /search-results`) and `POST /search-tokens` are now in
  `docs/protocol.md`. The suites do not have cases for them yet (step 1 below).

## Step 1: the contract gaps (done)

The four steps and the "also before" items are done on `feat/joe/scribe-v1`. ADR 0017 has the
decisions.

1. **Search endpoint cases.** Done. `searchEndpointCases()` and `endpointProvider()` run on each
   server entry with `search`. `tokenCases()` run on each entry with `tokens`. The fake server
   passes all of them.
2. **The `text` feature.** Done. Two vector cases, `embedText()`, and an `embedding` for each
   book. `fixtures/books.json` has the data set for the other languages.
3. **One file for each track.** Done. `packages/conformance/servers.d/<name>.json` and
   `packages/conformance/suite/providers.d/<name>.ts`.
4. **Protect the contracts.** Done. `CLAUDE.md` lists them.

Also done:

- `pg` and `@types/pg` are at the root.
- Fixed ports: Node 4100, Rails 4101, Django 4102, FastAPI 4103, Laravel 4104. Docker
  container prefixes: `scribe-hosted-`, `scribe-node-`, `scribe-rails-`, `scribe-py-`,
  `scribe-php-`.
- `X-Test-User` and `POST /test/reset` exist only in the test app of each server. Each
  language track checks the built gem, wheel or Composer archive with `grep` before the merge.

## Track merges

| Track | Branch                  | State                                                        |
| ----- | ----------------------- | ------------------------------------------------------------ |
| Rails | `feat/joe/scribe-rails` | Merged. M9 commands and tokens. 86 RSpec examples. ADR 0060. |

Last full gate (after the Node server merge, 2026-12-03): all 11 steps pass.

| Step        | Count                                                       |
| ----------- | ----------------------------------------------------------- |
| unit        | Vitest 595 tests; script tests 21                           |
| ember       | 39 tests                                                    |
| guide       | 17 tests                                                    |
| ruby        | 86 examples                                                 |
| python      | 57 (Django), 22 (FastAPI)                                   |
| php         | 71 tests, 237 assertions                                    |
| conformance | 361 cases (no engine URLs set; the live entries do not run) |

Open items for the integration session (from the track reports):

- A run resource has no history entry id. The client finds the entry through
  `GET /history-entries` (palette `findEntry`). Add the entry id to the run `meta` in all
  servers.
- Stories cannot import `@scribe-ts/test-support` (`ember/no-test-support-import`). The fakes
  for stories are in `test-app/tests/<track>/`.
- Some tests import other workspace packages by relative path, because the packages do not
  have each other as devDependencies (conformance and the adapters, palette and
  test-support). Each import has a `shortcut:` comment.
- CI (`ci.yml`) needs Docker services for the live entries: pgvector (`SCRIBE_PG_URL`),
  ParadeDB (`SCRIBE_PARADEDB_URL`; it needs `CREATE EXTENSION vector` first), PostgREST
  (`SCRIBE_POSTGREST_URL`), Typesense, Meilisearch, Elasticsearch and OpenSearch
  (`docker/docker-compose.yml`). Neon `lakebase_text` is opt-in (`SCRIBE_LAKEBASE_URL`).
- Neon deprecates `pg_search`. M12 uses `bm25-lakebase` on Neon.
- `pnpm build` can race in a clean checkout: `tsc --build` of a package also builds the
  packages that it references, while `pnpm -r` builds them too. One CI run failed this way.
- Wave 2 of the language tracks: the search endpoint on Postgres (copy the SQL of
  `packages/server/src/search/postgres.ts`) and the indexers, for Rails, Django, FastAPI and
  Laravel.
- The search suite has no hybrid case. Algolia does not declare `filters`, because one case
  mixes a facet filter and a numeric filter in one `or`.

## The tracks

Each track works in its own worktree on `feat/joe/scribe-<track>`, owns only its files, runs
format, lint, typecheck and its own tests (not the full gate), and commits on each green check.
The integration session merges one track at a time and runs the full gate after each merge.

| Track           | Owns                                                                          | Milestones                   |
| --------------- | ----------------------------------------------------------------------------- | ---------------------------- |
| Search UI       | `local`, `ember`, `harnesses/search`, its stories, tests and guide folder     | M1, M2                       |
| Palette         | `palette`, `commands-client`, `harnesses/palette`, its stories and tests      | M3, client side of M4 and M5 |
| Node server     | `server`, `express`, `fastify`, `hono`, `next`, `postgres`, `postgrest`       | M4, M5 server side, M7, M8   |
| Hosted adapters | `typesense`, `meilisearch`, `algolia`, `elasticsearch`, `pinecone`, `docker/` | M6                           |
| Rails           | `ruby/scribe-rails`, its `servers.d` file                                     | M9 (commands first)          |
| Python          | `python/*`, its `servers.d` files                                             | M10 (commands first)         |
| Laravel         | `php/scribe-laravel`, its `servers.d` file                                    | M11 (commands first)         |

The language tracks run the conformance app on SQLite. Their search endpoint, keys and
indexers come in a second wave, after the Node server track sets the reference SQL (M7, M8).

The integration session keeps: `ci.yml` (Docker services, the language servers), M12 (the
Neon project), M13 (site, guide, stories) and M14 (release tooling in `~/.claude/skills`).

## Milestones

| Milestone                           | State                                                |
| ----------------------------------- | ---------------------------------------------------- |
| Plan                                | done                                                 |
| M0 Scaffold, protocol, test support | done                                                 |
| M1 Search core, in-browser provider | done                                                 |
| M2 Search UI                        | done                                                 |
| M3 Palette                          | done                                                 |
| M4 Node command server, client      | done                                                 |
| M5 Undo, redo, history              | done (Dovetail push not done)                        |
| M6 Hosted search adapters           | done                                                 |
| M7 Postgres search                  | done (lakebase not run live)                         |
| M8 Scoped keys, indexers (Node)     | done (indexers on fixtures only)                     |
| M9 Rails                            | commands, tokens (search endpoint, indexers: wave 2) |
| M10 Django, FastAPI                 | commands, tokens (search endpoint, indexers: wave 2) |
| M11 Laravel                         | commands, tokens (search endpoint, indexers: wave 2) |
| M12 Neon demo backend               | not started (local session)                          |
| M13 Site, guide, stories            | not started (local session)                          |
| M14 Release tooling                 | not started (local session)                          |

## Machine notes

- Node 24 through volta: `volta run --node 24.11.1 pnpm gate`.
- Composer 2.7 or later. On the first machine, `~/.local/bin/composer` is 2.11.
- uv installs Python 3.12 for the Python packages.
