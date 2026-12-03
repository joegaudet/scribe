# 0010: The server command log, undo and redo

## Status

Proposed (plan, 2026-12-03).

## Decision

- The log is beside the application tables. The application tables stay the source of
  truth. Scribe never replays the log to build them.
- One log row for each logged write: `seq` (gapless in its scope), `command_id`, `user`,
  `client_id`, `group`, `scope`, and change rows.
- A change row has `model`, `object_id`, `op` (create, update, delete), `before`, `after` and
  versions. An update keeps only changed fields.
- Each logged model has a `version` that each save moves up by one.
- Undo reverts a group, newest change first, through a `Reverter` that the host registers
  for each model. The reverter writes through the host's own code.
- Undo is refused if a record is not at the logged `version_after`. The client shows the
  refusal UI.
- The client undo stack holds local undos and server history entries in one order.

### How host writes reach the log

Most logged writes go through the host's own endpoints, not through a Scribe route. So each
stack has a write wrapper:

| Stack   | Wrapper                                   |
| ------- | ----------------------------------------- |
| Rails   | A controller concern                      |
| Django  | A DRF viewset mixin and a view decorator  |
| FastAPI | A dependency                              |
| Node    | Middleware for Express, Fastify and Hono  |
| Next.js | A route handler wrapper                   |
| Laravel | Middleware                                |

- The wrapper reads the headers of ADR 0009, opens a command, and runs the write in one
  transaction. On success, it writes the log row in the same transaction and sets
  `X-Command-Seq`. On an error, it rolls back all of it.
- The host code calls `record(instance, before, after)` next to each write. Scribe does not
  use ORM hooks (Active Record callbacks, Django signals, Eloquent observers) for this.
  Reason: bulk updates skip the hooks, so a hook-based log misses changes with no error.
  Casefleet made the same choice.
- With no open command (a job, a console task), `record()` does nothing.
- On the client, a WarpDrive request handler adds `X-Command`, `X-Command-Group`,
  `X-Command-Client-Id` and `If-Match` to the host's requests while a command runs. It ships
  in `@scribe-ts/commands-client`.

## Consequences

- Each server ships the log tables as a migration.
- The M4 storage interface follows this shape: open, record, commit, revert.
