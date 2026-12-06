# 0073: FastAPI parity with Django

## Status

Proposed (Python track, 2026-12-06). It adds detail to ADRs 0070 and 0072. The maintainer
asked for FastAPI to support each part of Django, with the same JSON:API answers.

## Context

An audit compared `scribe-django` and `scribe-fastapi`. The routes, the protocol and the search
SQL are in the shared `_core`, so they were already the same. These parts were not:

- Django has `manage.py scribe_reindex`. FastAPI had no command line.
- Django can send jobs to Celery. FastAPI ran jobs only in background tasks.
- The FastAPI log kept naive times, so `createdAt` of a history entry had no `Z`.
- The Django table of changes has an index on its log key. The FastAPI table had none.
- The FastAPI write wrapper opened a command for `OPTIONS`.

## Decision

- **A command line:** `python -m scribe_fastapi reindex <module:scribe> <name>`. The first
  argument names the `Scribe` object, in the form of uvicorn. `Scribe(indexers=...)` names the
  indexers, as `SCRIBE["INDEXERS"]` on Django. The output is the same as the Django command.
- **Celery:** `CeleryJobs(task)` calls `task.delay(run_id)`. The host defines the task, and the
  task calls `scribe.run_job(run_id)`. FastAPI has no global settings, so the package cannot
  ship the task, as Django does.
- **Times:** the log columns are `DateTime(timezone=True)`. The store gives each time in UTC.
- **The log tables** have each column, NULL rule and index of the Django migration. A test
  reads the Django migration and checks this.
- **`watch()`** gives a function that stops the watch, as `connect()` on Django.
- **Policy hooks:** FastAPI has no permission system, so there is no adapter. The hook is a
  plain function.

## Consequences

- A host that made the log tables before this change keeps naive time columns. The store reads
  them as UTC.
- An error that the `get_user` dependency of the host raises is answered by FastAPI, with its
  own body. A JSON:API error for it needs new error mapping outside `_core`, so it is not in
  this change.
