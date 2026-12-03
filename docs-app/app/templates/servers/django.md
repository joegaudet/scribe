# Django

`scribe-django` is the Scribe command server for Django. It has the command catalog, the
command log with undo, jobs, the search view, scoped search keys and indexers. It needs
Python 3.11 or later, Django 4.2 or later and `jsonschema`.

## Install

Add the app, and mount the routes of the command protocol:

```python
INSTALLED_APPS = [..., "scribe_django"]

urlpatterns = [..., path("scribe/", include("scribe_django.urls"))]
```

Run `python manage.py migrate`. The migration makes the log tables.

The views keep the CSRF check of Django. A browser client must send the CSRF token. Give it
with the `headers` option of the commands client.

## Commands

The `@command` decorator registers a function as a command. The arguments are a JSON Schema.
The server checks them before the command runs.

```python
from scribe_django import RunContext, command
from scribe_django.writes import check_version, record, snapshot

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
    note = Note.objects.get(pk=ctx.context["note"])
    check_version(note)
    before = snapshot(note)
    note.title = ctx.args["title"]
    note.version += 1
    note.save()
    record(note, before, snapshot(note))
```

Import the module of your commands in the `ready()` method of an app.

The decorator takes the `id` and the `title`. It also takes these keyword arguments: `needs`,
`arguments`, `steps`, `undoable`, `section`, `aliases`, `keys`, `allowed`, `options` and
`scope`. `scope` is a string or a function of the context.

The function gets a `RunContext`:

- `ctx.args` and `ctx.context` are dictionaries.
- `ctx.user` is the request user.
- `ctx.actor` is the user id in the log.

A step asks for one argument. Give its options with `options=fn(ctx, step, q)`. The function
gives a list, or a sliceable query, of dictionaries with `label` and `value`, and optional
`kind` and `preview`. The server cuts it into pages.

```python
@command(
    "note.open",
    "Open a note",
    arguments={"type": "object", "properties": {"note": {"type": "string"}}, "required": ["note"]},
    steps=[{"name": "note", "title": "Choose a note", "source": "server", "preview": True}],
    options=lambda ctx, step, q: [
        {"label": n.title, "value": str(n.pk), "kind": "Note", "preview": {"body": n.body}}
        for n in Note.objects.filter(title__icontains=q).order_by("pk")
    ],
)
def open_note(ctx: RunContext) -> dict:
    return {"href": f"/notes/{ctx.args['note']}"}
```

## The write wrapper and `record()`

Each logged model has a `version` field. Each write moves it up by one. Call
`record(instance, before, after)` next to each write. `before` is `None` for a create, and
`after` is `None` for a delete. Scribe does not use Django signals, because bulk updates skip
them.

`record()` adds a change only while a command is open: in a run, or in a host write with the
`X-Command` header. In a job or a console task, it does nothing.

Host writes that do not go through a Scribe route use the write wrapper. It reads the headers
of the protocol, opens a command, and runs the view in one transaction. An answer with a status
of 400 or more rolls back the transaction.

```python
from scribe_django.writes import CommandWriteMixin, logged_write


@logged_write
def rename_note(request, id): ...


class NoteViewSet(CommandWriteMixin, viewsets.ModelViewSet): ...
```

The mixin of Django REST framework takes the user after the authentication of DRF. DRF is not a
dependency of this package. A retry with the same `X-Command-Client-Id` and user applies
nothing. It answers 200 with `{"meta": {"seq": n, "retry": true}}` and the `X-Command-Seq` of
the first write.

## The log tables and the migration

The app has the label `scribe`. The migration `0001_initial` makes three tables:

| Table                  | Content                                                |
| ---------------------- | ------------------------------------------------------ |
| `scribe_commandlog`    | One row for each logged command.                       |
| `scribe_commandchange` | One row for each change, with before and after values. |
| `scribe_commandrun`    | The runs of the commands, with status and progress.    |

## Undo and reverters

The default reverter of a model writes through `save()` and `delete()`, and sets `version`
itself. So the `save()` method of a logged model must not move `version` up.
To write through your own code, register a reverter. Each method gives the new version, or
`None`.

```python
from scribe_django.store import register_reverter

register_reverter(Note, MyNoteReverter())  # version(object_id), revert(change), reapply(change)
```

## Jobs

A command that is a generator function is a job. The run answers 202, and the client polls it.
The job yields its progress (0 to 1) and returns the result.

```python
@command("note.export", "Export the notes")
def export(ctx):
    yield 0.5
    return {"count": Note.objects.count()}
```

A job starts after the transaction commits. By default, it runs in a thread of the server
process. To use Celery, set `SCRIBE["JOBS"] = "scribe_django.jobs.CELERY"`. Celery is not a
dependency of this package. In a job, `ctx.user` is `None` and `ctx.actor` is the user id.

## Policy hooks

A command has the hook `allowed=fn(user, context)`. The catalog lists only the commands that
the hook allows. A run checks the hook again. `scribe_django.permissions.permissions("app.perm")`
makes a hook from Django permissions.

```python
from scribe_django.permissions import permissions


@command("note.delete", "Delete the note", needs=["note"], allowed=permissions("notes.delete_note"))
def delete(ctx): ...
```

The server checks the policy again on undo and redo.

## Settings

The setting `SCRIBE` is a dictionary. Each value is an object, or the dotted path of the object.

```python
SCRIBE = {
    "REGISTRY": "scribe_django.registry",  # the commands (this is the default)
    "ACTOR": "myapp.scribe.actor",  # actor(user) -> str, default str(user.pk)
    "TOKENS": "myapp.scribe.TOKENS",  # a TokenConfig, for POST /search-tokens
    "JOBS": "scribe_django.jobs.THREADS",  # THREADS (the default) or CELERY
    "SEARCH": "myapp.scribe.INDEXES",  # {name: SearchIndex}, for POST /search-results
    "INDEXERS": {"books": books},  # for the command scribe_reindex
}
```

## The search endpoint

`POST /search-results` runs the search SQL on Postgres tables. The strategies are `fts`,
`vector` and `hybrid`. The BM25 strategies are only in the Node server. The database needs the
extension `pg_trgm`, and `vector` for vectors. The driver is psycopg 3.

```python
from scribe_django import SearchIndex

INDEXES = {
    "books": SearchIndex(
        table="books",
        strategy="hybrid",
        searchable=["title", "author"],
        facets=["genre", "owner"],
        sortable=["year"],
        vector="embedding",
        allowed=lambda user: user.is_authenticated,
        filter=lambda user: {"field": "owner", "op": "eq", "value": str(user.pk)},
    )
}
```

`allowed` gives 403 when it returns `False`. `filter` gives a filter that the server joins to
the query filter with `and`. The column of a policy filter must be in `searchable`, `facets` or
`sortable`. This is why `owner` is in `facets`. `tsvector_column_sql(table, fields)` gives the SQL of a stored
tsvector column and its GIN index. Put it in a `RunSQL` migration. Then give the column as
`tsvector="search"`.

## Scoped search tokens

`POST /search-tokens` mints a scoped key for Typesense, Meilisearch or Algolia.

```python
from scribe_django import TokenConfig

TOKENS = TokenConfig(
    keys={"typesense": "<search key>", "meilisearch": {"key": "<key>", "uid": "<key uid>"}},
    indexes=["books"],
    filter=lambda user: {"field": "owner", "op": "eq", "value": str(user.pk)},
    allowed=lambda user, provider, index: user.is_authenticated,
)
```

The `filter` has only `eq` terms, joined with `and`. `ttl` is the life of a token in seconds.
The default is 3600.

## Indexers

An indexer sends the documents of a model to a search engine. The engines are
`TypesenseEngine`, `MeilisearchEngine`, `AlgoliaEngine`, `ElasticsearchEngine` (also
OpenSearch) and `PineconeEngine` (with your `embed(text)`). Keep their admin keys on the
server.

```python
from scribe_django import Indexer, TypesenseEngine
from scribe_django.indexing import QuerySetSource, connect

books = Indexer(
    TypesenseEngine(url="http://localhost:8108", api_key="<admin key>", collection="books"),
    map=lambda book: {"id": str(book.pk), "title": book.title},
    batch_size=100,
    source=lambda: QuerySetSource(Book.objects.all()),
)
connect(books, Book)  # post_save and post_delete, sent after the commit
```

Run `python manage.py scribe_reindex books` to send all records again. `books.reindex()` yields
its progress, so it is also the job of a command: `return (yield from books.reindex())`. For
Postgres, put the SQL of `tsvector_column_sql("books", ["title", "author"])` in a `RunSQL`
migration.

## Test the server

`tests/conformance` is the conformance app of the protocol. The conformance suite runs it over
HTTP. See [conformance](../testing/conformance.md).
