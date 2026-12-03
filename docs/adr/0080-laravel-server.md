# 0080: The Laravel command server

## Status

Accepted (M11, 2026-12-03).

## Context

ADR 0009 to 0013 define the protocol, the log, the DSL, the policy hooks and the jobs. Some
choices for Laravel are not in them.

## Decision

- **The DSL.** A command extends `Scribe\Laravel\Command` and has public properties (`id`,
  `title`, `needs`, `steps`, `undoable`, `ability`) and methods (`arguments()`, `allowed()`,
  `scope()`, `options()`, `handle()`). `Scribe::commands([...])` registers the classes.
- **One write path.** `Journal::run()` opens a command, runs the write in one transaction and
  appends the log row. `POST /command-runs` and the `scribe.command` middleware both use it.
- **The history entry id** is the group UUID, or a new UUID for a command with no group.
- **The seq** is gapless in its scope. A unique index on `(scope, seq)` refuses a second
  writer with the same seq.
- **Retries.** The run route keeps each run in `scribe_runs` with the user and the client id.
  The middleware keeps the first answer on the log row. A retry answers 200 with it.
- **Undo** writes through a `Reverter` for each model. Scribe gives the versions. The default
  is an `EloquentReverter` for the class of the morph map.
- **JSON Schema** checks use `opis/json-schema` 2.
- **Token filters.** The policy filter of `Tokens` is a list of `field => value` terms, joined
  with "and". The fake server allows only such filters too.
- **The conformance app** is an Orchestra Testbench app in `workbench/`, on a SQLite file, served
  with `php -S`. Its job of `note.export` has two steps on the database queue. Test-only
  middleware works one queued job before each `GET /command-runs/{id}`, as a worker does between
  two polls. So the suite sees `running` with progress 0.5, then `done`. The workbench and the
  tests are `export-ignore`, so they are not in the Composer package.

## Consequences

- A host with Octane must not share an open command between requests. `Journal` closes the
  command at the end of each `run()`.
- The search route and the indexers (wave 2) add their own classes and tables.
