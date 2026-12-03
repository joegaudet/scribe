# Scribe progress

Update this file at the end of each step. A new session starts here.

## State on 2026-12-03

- Integration branch: `feat/joe/scribe-v1`. `main` has only the plan.
- M0 is done: the scaffold, the gate (11 steps), `docs/protocol.md`, `@scribe-ts/protocol`,
  the search contract in `@scribe-ts/core`, the fake command server, the fake search provider,
  and the two conformance suites (26 command cases, 16 search cases). All pass.
- The search endpoint (`POST /search-results`) and `POST /search-tokens` are now in
  `docs/protocol.md`. The suites do not have cases for them yet (step 1 below).

## Next: close the contract gaps, then start the tracks

Do these four steps on `feat/joe/scribe-v1` before any track starts. Each one stops two
tracks from making different answers to the same question.

1. **Search endpoint cases.** Add cases for `POST /search-results` and `POST /search-tokens` to
   `@scribe-ts/conformance`, and make the fake command server pass them.
2. **A `text` feature.** Add `'text'` to `FEATURES` in `@scribe-ts/core`, and tag each keyword
   case with it. Add vector cases: a deterministic test `embed()` (feature hashing, 64
   dimensions) in `@scribe-ts/conformance`, and a vector field for `BOOKS`. Then Pinecone and a
   pure vector Postgres strategy can pass the suite.
3. **One file for each track in the suites.** Replace `servers.json` with
   `packages/conformance/servers.d/<name>.json`. Add a `providers.d/<name>.ts` folder for the
   search suite. A provider is active only when its URL is set in the environment.
4. **Protect the contracts.** Add these to the "do not edit" list in `CLAUDE.md`:
   `packages/core/src`, `packages/protocol/src`, `packages/conformance/src` and `suite/` (but
   not the drop-in folders), the root files of `packages/test-support/src` (but not
   `harnesses/*`), `docs/protocol.md`, `docs-app/app/templates/meta.json`. A track that finds
   a contract defect stops and reports it.

Also before the tracks start:

- Install `pg` and `@types/pg` at the root, so no track changes `pnpm-lock.yaml`.
- Fixed ports: Node 4100, Rails 4101, Django 4102, FastAPI 4103, Laravel 4104. Each Docker
  user gets a container name prefix.
- `X-Test-User` and `POST /test/reset` exist only in the test app of each server (Rails
  `spec/dummy`, the Django or FastAPI test project, the Testbench workbench). They are never in
  the gem, the wheel or the Composer package. Each track checks this with `grep`.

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

| Milestone                           | State |
| ----------------------------------- | ----- |
| Plan                                | done  |
| M0 Scaffold, protocol, test support | done  |
| M1 Search core, in-browser provider |       |
| M2 Search UI                        |       |
| M3 Palette                          |       |
| M4 Node command server, client      |       |
| M5 Undo, redo, history              |       |
| M6 Hosted search adapters           |       |
| M7 Postgres search                  |       |
| M8 Scoped keys, indexers (Node)     |       |
| M9 Rails                            |       |
| M10 Django, FastAPI                 |       |
| M11 Laravel                         |       |
| M12 Neon demo backend               |       |
| M13 Site, guide, stories            |       |
| M14 Release tooling                 |       |

## Machine notes

- Node 24 through volta: `volta run --node 24.11.1 pnpm gate`.
- Composer 2.7 or later. On the first machine, `~/.local/bin/composer` is 2.11.
- uv installs Python 3.12 for the Python packages.
