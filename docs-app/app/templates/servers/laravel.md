# Laravel

`joegaudet/scribe-laravel` is the Scribe command server for Laravel. It is not
`knuckleswtf/scribe`, the Laravel package that writes API documentation. The two packages have
a similar name and do different work. Check the name before you run `composer require`.

The Scribe package has the command catalog, the command log with undo, queued jobs, the search
route, scoped search keys and indexers. It needs PHP 8.2 or later and Laravel 11 or 12.

## Install

```bash
composer require joegaudet/scribe-laravel
php artisan migrate
```

The service provider loads itself. It adds the routes of the command protocol below `/scribe`.
It also loads the migration of the log tables.

| Config key          | Default   | Meaning                       |
| ------------------- | --------- | ----------------------------- |
| `scribe.path`       | `scribe`  | The mount path of the routes. |
| `scribe.middleware` | `['api']` | The middleware of the routes. |

Scribe ships no authentication. It takes the user from `$request->user()`. To change this, call
`Scribe::resolveUserUsing(fn (Request $request) => ...)`.

## Commands

A command is a class that extends `Scribe\Laravel\Command`. Register each class in a service
provider with `Scribe::commands()`.

```text
use Scribe\Laravel\Command;
use Scribe\Laravel\Facades\Scribe;
use Scribe\Laravel\Invocation;

final class RenameNote extends Command
{
    public string $id = 'note.rename';
    public string $title = 'Rename the note';
    public array $needs = ['note'];
    public bool $undoable = true;

    public function arguments(): array
    {
        return ['type' => 'object', 'properties' => ['title' => ['type' => 'string', 'maxLength' => 80]], 'required' => ['title']];
    }

    public function scope(array $context): ?string
    {
        return 'notes:1';
    }

    public function handle(Invocation $run): mixed
    {
        $note = Note::findOrFail($run->context['note']);
        Scribe::ifMatch($note);
        $before = $note->getAttributes();
        $note->update(['title' => $run->arguments['title']]);
        Scribe::record($note, $before, $note->getAttributes());

        return null;
    }
}

Scribe::commands([RenameNote::class]);
```

A command class has these members: `$id`, `$title`, `$section`, `$aliases`, `$keys`, `$needs`,
`$steps`, `$undoable` and `$ability`. It has these methods: `arguments()`, `allowed()`,
`scope()`, `options()` and `handle()`.

- `arguments()` is a JSON Schema. Scribe checks each run against it with `opis/json-schema`.
- `handle()` gives the result of the run. For a long command, it gives a queued job.
- `$steps` is a list of steps. A step is `['name' => ..., 'title' => ..., 'source' => 'server',
'preview' => true]`. With the source `server`, `options($step, $q, $user)` gives the
  options. Scribe cuts them into pages.

```text
public array $steps = [['name' => 'note', 'title' => 'Choose a note', 'source' => 'server', 'preview' => true]];

public function options(string $step, string $q, mixed $user): iterable
{
    return Note::where('title', 'ilike', "%{$q}%")->orderBy('id')->get()->map(fn (Note $note) => [
        'label' => $note->title,
        'value' => (string) $note->id,
        'kind' => 'Note',
        'preview' => ['body' => $note->body],
    ]);
}
```

## The write wrapper and `record()`

Call `Scribe::record($model, $before, $after)` next to each write. `$before` is null for a
create, and `$after` is null for a delete. The `version` field of each side gives the versions.
Scribe does not use Eloquent observers for the log, because bulk updates skip them. With no
open command, for example in a job or a console task, `record()` does nothing.

`Scribe::ifMatch($model)` checks the version of the model against `If-Match`. A different
version gives 409 `stale`.

Use the trait `Scribe\Laravel\Versioned` on a logged model. Each save moves `version` up by one.

The middleware `scribe.command` is the write wrapper. Put it on the write routes of your own
app. It reads `X-Command`, `X-Command-Group`, `X-Command-Client-Id` and `If-Match`, and runs the
route in one transaction. On a 2xx answer, it writes the log row and sets `X-Command-Seq`. On
another answer, it rolls back the writes and the log. A request without `X-Command` is not
logged.

```text
Route::patch('notes/{note}', UpdateNote::class)->middleware('scribe.command');
```

## The log tables and the migration

`php artisan migrate` runs the migration of the package. It makes three tables:

| Table             | Content                                                |
| ----------------- | ------------------------------------------------------ |
| `scribe_commands` | One row for each logged command.                       |
| `scribe_changes`  | One row for each change, with before and after values. |
| `scribe_runs`     | The runs of the commands, with status and progress.    |

## Undo and reverters

Undo writes each record back through a reverter. A model of the morph map, or a class that is
an Eloquent model, gets an `EloquentReverter`. To write through your own code, register a
reverter. It implements `Scribe\Laravel\Reverter` with three methods: `version($id)`,
`put($id, $fields, $version)` and `remove($id)`.

```text
Scribe::reverter('note', new NoteReverter);
```

## Jobs

`handle()` can give a queued job that uses the trait `Scribe\Laravel\Jobs\TracksRun`. The run
answers 202 with the status `queued`. Scribe dispatches the job on the queue of your app. The
job calls `$this->progress(0.5)` and `$this->finish($result)`. A failed job sets the run to
`failed`.

## Policy hooks

A command is allowed when each of these allows the user:

1. The Gate ability in `$ability`, if the command has one. The Gate gets the command and the
   context.
2. Each closure of `Scribe::authorize(fn ($user, Command $command, array $context) => ...)`.
3. The method `allowed($user, $context)` of the command.

The catalog lists only the commands that are allowed. A run checks the hooks again.

## The search endpoint

`POST /search-results` runs the search SQL on the tables that you register. It needs Postgres
with `pg_trgm`, and `vector` (pgvector) for the `vector` and `hybrid` strategies. The
strategies are `fts`, `vector` and `hybrid`. The BM25 strategies are only in the Node server.

```text
use Scribe\Laravel\Search\SearchIndex;

Scribe::searchIndex('books', new SearchIndex(
    table: 'books',
    searchable: ['title', 'author'],
    facets: ['genre', 'owner'],
    sortable: ['year', 'pages'],
    strategy: 'hybrid',
    vector: 'embedding',
    ability: 'search-books',
    allowed: fn ($user) => $user !== null,
    filter: fn ($user) => ['field' => 'owner', 'op' => 'eq', 'value' => $user->getAuthIdentifier()],
));
```

- `searchable` lists the most important field first.
- A refusal of `allowed`, or of the Gate `ability`, gives 403. The Gate gets the index name.
- `filter` gives a filter for the user. Scribe joins it to the query filter with `and`.
- `connection` sets the database connection of an index. The default is the default connection.
- `SearchIndex::tsvectorColumnSql('books', ['title', 'author'])` gives the SQL of a stored
  tsvector column with a GIN index. Give its name as `tsvector: 'search'`.

## Scoped search tokens

`POST /search-tokens` mints keys for Typesense, Meilisearch and Algolia.

```text
use Scribe\Laravel\Tokens;

Scribe::tokens(new Tokens(
    keys: ['typesense' => env('TYPESENSE_SEARCH_KEY'), 'meilisearch' => ['key' => '...', 'uid' => '...'], 'algolia' => '...'],
    indexes: ['books'],
    filter: fn ($user) => ['owner' => $user->getAuthIdentifier()],
    allowed: fn ($user, string $provider, string $index) => true,
));
```

The filter of a token is a list of `field => value` terms, joined with `and`. This differs from
the filter of a search index. `ttl` is the life of a token in seconds. The default is 3600.

## Indexers

An indexer sends the records of one model to a search engine. It calls the REST API of the
engine with the HTTP client of Laravel.

```text
use Scribe\Laravel\Indexing\Indexer;
use Scribe\Laravel\Indexing\TypesenseEngine;

Scribe::indexer('books', new Indexer(
    model: Book::class,
    engine: new TypesenseEngine(url: env('TYPESENSE_URL'), apiKey: env('TYPESENSE_ADMIN_KEY'), collection: 'books'),
    map: fn (Book $book) => ['id' => (string) $book->id, 'title' => $book->title, 'year' => $book->year],
    batchSize: 100,
));
```

- `Scribe::indexer()` adds model hooks. A save upserts the document, and a delete deletes it,
  after the commit of the transaction.
- The undo and redo of Scribe write through Eloquent, so they also update the index.
- `php artisan scribe:reindex [books]` sends all records again, in batches.
- `reindex()` gives its progress to a closure. In a queued job of a command, that is the job
  hook: `$indexer->reindex(fn (float $p) => $this->progress($p))`.
- The engines are `TypesenseEngine`, `MeilisearchEngine`, `AlgoliaEngine`,
  `ElasticsearchEngine` (also for OpenSearch) and `PineconeEngine`. `PineconeEngine` takes an
  `embed` closure of your app, because Scribe ships no model.
- On Postgres, use `SearchIndex::tsvectorColumnSql()`. It needs no indexer.

## Test the server

The `workbench/` folder of the package is the conformance app of the protocol. The conformance
suite runs it over HTTP. See [conformance](../testing/conformance.md).
