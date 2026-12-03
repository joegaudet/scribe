# joegaudet/scribe-laravel

Scribe for Laravel: the command server, the command log with undo, the search route, scoped
search keys and indexers.

This is not `knuckleswtf/scribe`, the Laravel API documentation package.

Part of [Scribe](https://joegaudet.com/scribe/). Not released yet. The search route and the
indexers come in a later release.

## Install

```bash
composer require joegaudet/scribe-laravel
php artisan migrate
```

The service provider loads itself. It adds the routes of the command protocol below `/scribe`
and the log tables `scribe_commands`, `scribe_changes` and `scribe_runs`.

| Config              | Default   | Meaning                       |
| ------------------- | --------- | ----------------------------- |
| `scribe.path`       | `scribe`  | The mount path of the routes. |
| `scribe.middleware` | `['api']` | The middleware of the routes. |

Scribe ships no auth. It takes the user from `$request->user()`. To change this, call
`Scribe::resolveUserUsing(fn (Request $request) => ...)`.

## Commands

A command is a class. Register each class in a service provider.

```php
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

- `arguments()` is a JSON Schema. Scribe checks each run against it with `opis/json-schema`.
- `steps` and `options()` give the options of a step. Scribe cuts them into pages.
- `handle()` gives the result. For a long command, it gives a queued job (see below).

## The command log

Call `Scribe::record($model, $before, $after)` next to each write. `$before` is null for a
create, and `$after` is null for a delete. The `version` field of each side gives the versions.
Scribe does not use Eloquent observers, because bulk updates skip them (ADR 0010). With no open
command (a job or a console task), `record()` does nothing.

`Scribe::ifMatch($model)` checks the version of the model against `If-Match`. A different
version gives 409 `stale`.

Use the `Scribe\Laravel\Versioned` trait on a logged model. Each save moves `version` up by one.

### Host write routes

The middleware `scribe.command` is the write wrapper. Put it on the host's own write routes.
It reads `X-Command`, `X-Command-Group`, `X-Command-Client-Id` and `If-Match`, and runs the
route in one transaction. On a 2xx answer, it writes the log row and sets `X-Command-Seq`. On
another answer, it rolls back the writes and the log. A request without `X-Command` is not
logged.

```php
Route::patch('notes/{note}', UpdateNote::class)->middleware('scribe.command');
```

### Undo and redo

Undo writes each record back through a `Reverter`. A model of the morph map gets an
`EloquentReverter`. To write through your own code, register a reverter:

```php
Scribe::reverter('note', new NoteReverter);
```

## Policy hooks

A command is allowed when each of these allows the user (ADR 0012):

1. The Gate ability in `$ability`, if the command has one. The Gate gets the command and the
   context.
2. Each closure of `Scribe::authorize(fn ($user, Command $command, array $context) => ...)`.
3. The `allowed($user, $context)` method of the command.

## Jobs

`handle()` can give a queued job that uses `Scribe\Laravel\Jobs\TracksRun`. The run answers 202
with the status `queued`, and Scribe dispatches the job on the host queue. The job calls
`$this->progress(0.5)` and `$this->finish($result)`. A failed job sets the run to `failed`.

## Scoped search keys

`POST /search-tokens` mints keys for Typesense, Meilisearch and Algolia (ADR 0002).

```php
Scribe::tokens(new Tokens(
    keys: ['typesense' => env('TYPESENSE_SEARCH_KEY'), 'meilisearch' => ['key' => '...', 'uid' => '...'], 'algolia' => '...'],
    indexes: ['books'],
    filter: fn ($user) => ['owner' => $user->getAuthIdentifier()],
    allowed: fn ($user, string $provider, string $index) => true,
));
```

The filter is a list of `field => value` terms, joined with "and".

## Tests

```bash
composer install
vendor/bin/pest
```

The `workbench/` folder has the conformance app of `docs/protocol.md`. `sh workbench/serve.sh`
starts it on port 4104. `pnpm conformance` at the repo root runs the suite against it. The
workbench and the tests are not in the Composer package (`.gitattributes`).
