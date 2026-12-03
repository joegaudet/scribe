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

## Consequences

- Each server ships the log tables as a migration.
