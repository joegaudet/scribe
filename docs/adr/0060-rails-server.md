# 0060: The Rails command server

## Status

Accepted (M9, Rails track, 2026-12-03).

## Context

ADR 0009 to 0013 give the protocol, the log, the DSL, the policy hooks and the jobs. Some
choices for Rails are not in them.

## Decision

- **The engine.** `Scribe::Rails::Engine` isolates the `Scribe` namespace. The controllers use
  `ActionController::API`, and they parse the JSON:API body from `raw_post`. The host does not
  register a MIME type.
- **The DSL.** `Scribe::Command` keeps its settings in `class_attribute`, so a base class can
  give a scope to all its subclasses. `config.commands` takes classes or class names.
- **Pundit.** `policy PolicyClass, :query?` calls `PolicyClass.new(user, context).query?`. This
  is the shape of a Pundit policy, so the gem does not depend on Pundit.
- **The log tables.** `scribe_log_entries` has `seq` (unique in each scope), `entry_key` (the
  group, or a new UUID) and the undo state of the entry. `scribe_changes` keeps the class name
  of each record, so the default reverter finds the model.
- **Retries.** `scribe_replies` keeps the first answer for each user and client id. The run
  route and the controller concern use it.
- **Versions.** `Scribe::Versioned` sets `version` with Active Record callbacks. Only the
  version uses callbacks. The log uses `record()` (ADR 0010).
- **Jobs.** A job command runs in `Scribe::CommandJob`, and the run row keeps its state. `call`
  can use `progress(fraction)` and `requeue`. `requeue` lets a long job give back its worker
  between steps.
- **The conformance app.** It runs on SQLite in a new file at each boot. Its queue adapter
  holds the jobs, and a middleware performs one job before each poll of a run. So the two polls
  of `note.export` give the same answers on each run of the suite.

## Consequences

- The seq of a scope is `MAX(seq) + 1` in the transaction. Two writes that race in one scope
  can fail on the unique index. A lock row for each scope is the fix if this occurs.
- The options of a step are cut into pages in memory. A step with very many options needs a
  paged `options` method later.
