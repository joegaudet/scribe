# scribe-fastapi

Scribe for FastAPI: the command router, the command log with undo, the search route, scoped
search keys and indexers.

Part of [Scribe](https://joegaudet.com/scribe/). Not released yet.

## Install

Make the log tables, create a `Scribe` object, and mount the routes of the command protocol:

```python
from scribe_fastapi import Scribe
from scribe_fastapi.models import metadata

metadata.create_all(engine)

scribe = Scribe(session_factory=SessionLocal, get_user=current_user)
scribe.mount(app, prefix="/scribe")
```

`session_factory` makes a SQLAlchemy `Session`. `get_user` is a FastAPI dependency that gives
the current user. Scribe ships no auth. `mount()` adds the routes and the error handlers of the
write wrapper. [Settings](#settings) has the other arguments.

The log tables are `scribe_command_log`, `scribe_command_change` and `scribe_command_run`.
They have the columns and the indexes of the Django migration. With Alembic, add `metadata` to
the target metadata in `env.py`, and make a revision with `--autogenerate`:

```python
from scribe_fastapi.models import metadata as scribe_metadata

target_metadata = [Base.metadata, scribe_metadata]
```

Each answer of the Scribe routes is a JSON:API document with the media type
`application/vnd.api+json`, as on Django. An error that your `get_user` dependency raises is
not a Scribe error. FastAPI answers it with its own body.

## Commands

The `@command` decorator registers a function as a command. The arguments are JSON Schema.
The server checks them before the command runs.

```python
from scribe_fastapi import RunContext, command
from scribe_fastapi.writes import check_version, record, snapshot

TITLE = {"type": "string", "minLength": 1, "maxLength": 80}


@command(
    "note.rename",
    "Rename the note",
    needs=["note"],
    arguments={"type": "object", "properties": {"title": TITLE}, "required": ["title"]},
    undoable=True,
    scope="notes:1",
)
def rename(ctx: RunContext) -> None:
    note = ctx.session.get(Note, int(ctx.context["note"]))
    check_version(note)  # 409 stale when If-Match names another version
    before = snapshot(note)
    note.title = ctx.args["title"]
    note.version += 1
    ctx.session.flush()
    record(note, before, snapshot(note))
```

Import the module of your commands before the first request.

- `ctx.args`, `ctx.context`, `ctx.user` (the result of `get_user`), `ctx.actor` (the user id in
  the log) and `ctx.session` (the session of the run).
- `options=fn(ctx, step, q)` gives the options of a step: a list of
  `{"label", "value", "kind", "preview"}`. The server cuts it into pages.
- `allowed=fn(user, context)` is the policy hook. The catalog lists only allowed commands,
  and a run checks the hook again. Undo and redo check it too. FastAPI has no permission
  system, so the hook is a plain function, for example
  `allowed=lambda user, context: user.is_admin`.
- `scope` is a string or `fn(ctx)`. A scope in the `X-Command` header has priority.

### Jobs

A command that is a generator function is a job. The run answers `202`, and the client polls
it. The job yields its progress (0 to 1) and returns the result:

```python
@command("note.export", "Export the notes")
def export(ctx):
    yield 0.5
    return {"count": ctx.session.scalar(select(func.count()).select_from(Note))}
```

A job starts after the response. By default, it runs in a background task of FastAPI, with a
new session. To use Celery, give `CeleryJobs` a task that calls `scribe.run_job(run_id)`:

```python
from celery import shared_task
from scribe_fastapi.jobs import CeleryJobs


@shared_task(name="myapp.run_scribe_job")
def run_scribe_job(run_id: str) -> None:
    scribe.run_job(run_id)


scribe = Scribe(
    session_factory=SessionLocal, get_user=current_user, jobs=CeleryJobs(run_scribe_job)
)
```

Celery is not a dependency of this package. In a job, `ctx.user` is `None` and `ctx.actor` is
the user id.

## The command log

Each logged model has a `version` column. Each write moves it up by one. The host code calls
`record(instance, before, after)` after a flush: `before` is `None` for a create, and `after`
is `None` for a delete. Scribe does not use ORM events, because bulk updates skip them.

`record()` adds a change only while a command is open: in a run, or in a host write with the
`X-Command` header. In a job or a console task, it does nothing.

### The write wrapper

Host writes that do not go through a Scribe route use the `scribe.write` dependency. It reads
the headers of the protocol and opens a command. It commits the session when the endpoint
returns, and rolls back when the endpoint raises an error.

```python
from scribe_fastapi import Write


@app.patch("/notes/{id}")
def rename_note(id: int, title: str = Body(embed=True), write: Write = scribe.write):
    note = write.session.get(Note, id)
    ...
```

Use `write.session` for the writes of the endpoint. To roll back, raise an error, for example
`HTTPException(422)`. An answer that the endpoint returns commits, also with a status of 400
or more. A request with `GET`, `HEAD` or `OPTIONS` opens no command.

The dependency sets `X-Command-Seq` on the answer. A retry with the same
`X-Command-Client-Id` and user applies nothing. It answers `200` with
`{"meta": {"seq": n, "retry": true}}` and the `X-Command-Seq` of the first write.

### Undo and redo

The default reverter writes the mapped object through the session, and sets `version` itself.
To write through your own code, register a reverter:

```python
from scribe_fastapi.store import register_reverter

register_reverter(Note, MyNoteReverter())  # version(), revert(), reapply() with the session
```

The log finds a model by `module:QualifiedName`, so do not move a logged model to another
module.

## Settings

The arguments of `Scribe` are the settings:

```python
scribe = Scribe(
    session_factory=SessionLocal,  # makes a SQLAlchemy Session
    get_user=current_user,  # a FastAPI dependency that gives the user
    registry=registry,  # the commands (this is the default)
    actor=actor,  # actor(user) -> str, default str(user.id)
    tokens=TOKENS,  # a TokenConfig, for POST /search-tokens
    jobs=CeleryJobs(run_scribe_job),  # the default runs each job in a background task
    search=INDEXES,  # {name: SearchIndex}, for POST /search-results
    indexers={"books": books},  # for python -m scribe_fastapi reindex
)
```

### Scoped search keys

`POST /search-tokens` mints a scoped key for Typesense, Meilisearch or Algolia (ADR 0002):

```python
from scribe_fastapi import TokenConfig

TOKENS = TokenConfig(
    keys={"typesense": "<search key>", "meilisearch": {"key": "<key>", "uid": "<key uid>"}},
    indexes=["books"],
    filter=lambda user: {"field": "owner", "op": "eq", "value": str(user.id)},
    allowed=lambda user, provider, index: user is not None,
)
```

### Search on Postgres

`POST /search-results` runs the search SQL of ADR 0003 on Postgres tables, on the database of
`session_factory`. The strategies are `fts` (tsvector, `ts_rank_cd` and pg_trgm for typos),
`vector` (pgvector) and `hybrid` (reciprocal rank fusion). The database needs the extensions
`pg_trgm` and, for vectors, `vector`. The driver is psycopg 3.

```python
from scribe_fastapi import SearchIndex

INDEXES = {
    "books": SearchIndex(
        table="books",
        strategy="hybrid",
        searchable=["title", "author"],
        facets=["genre"],
        sortable=["year"],
        vector="embedding",
        allowed=lambda user: user is not None,  # False gives 403
        filter=lambda user: {"field": "owner", "op": "eq", "value": str(user.id)},
    )
}
```

`filter(user)` gives a filter that the server joins to the query filter with `and`.
`tsvector_column_sql(table, fields)` gives the SQL of a stored tsvector column and its GIN
index. Give its column as `tsvector="search"`, and the search uses it. Each hit has the `id`
of its document as a string, so `pushHits` can put the hits in the WarpDrive store.

### Indexers

An indexer sends the documents of a model to a search engine (ADR 0072). The engines are
`TypesenseEngine`, `MeilisearchEngine`, `AlgoliaEngine`, `ElasticsearchEngine` (also
OpenSearch) and `PineconeEngine` (with your `embed(text)`). They use the REST API of the
engine. Keep their admin keys on the server.

```python
from sqlalchemy import select

from scribe_fastapi import Indexer, TypesenseEngine
from scribe_fastapi.indexing import SelectSource, watch

books = Indexer(
    TypesenseEngine(url="http://localhost:8108", api_key="<admin key>", collection="books"),
    map=lambda book: {"id": str(book.id), "title": book.title},
    batch_size=100,
    source=lambda: SelectSource(SessionLocal, select(Book).order_by(Book.id)),
)
watch(books, Book, SessionLocal)  # sent after each commit
```

`watch()` gives a function that stops the watch. Add `indexers={"books": books}` to `Scribe`,
and run `python -m scribe_fastapi reindex myapp.main:scribe books`. `myapp.main:scribe` is your
`Scribe` object, as `module:attribute`. `books.reindex()` yields its progress, so it is also
the job of a command: `return (yield from books.reindex())`. In your own code,
`scribe_fastapi.indexing.reindex(books)` runs it to the end. For Postgres, run the SQL of
`tsvector_column_sql("books", ["title", "author"])` in a migration, for example with
`op.execute()` in Alembic.

## Tests

`uv run pytest` runs the unit tests. The conformance app of `docs/protocol.md` is in
`tests/conformance`. `pnpm conformance` starts it on port 4103. With
`SCRIBE_FASTAPI_PG_URL` set, it also starts it on Postgres on port 4113, with the `books`
index. The tests in `tests/test_search_postgres.py` run only when that variable is set.
