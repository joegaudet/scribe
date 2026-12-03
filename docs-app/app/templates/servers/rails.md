# Rails

`scribe-rails` is the Scribe command server for Rails. It is a Rails engine. It has the command
catalog, the command log with undo, jobs, the search endpoint, scoped search keys and indexers.
It needs Ruby 3.3 or later and Rails 7.1 or later.

## Install

Add the gem. Copy the log tables to your app, and mount the engine.

```ruby
# Gemfile
gem "scribe-rails"
```

```bash
bin/rails scribe:install:migrations
bin/rails db:migrate
```

```ruby
# config/routes.rb
mount Scribe::Rails::Engine => "/scribe"
```

Scribe ships no authentication. Give it the current user in an initializer:

```ruby
# config/initializers/scribe.rb
Scribe.configure do |config|
  config.current_user = ->(controller) { controller.request.env["warden"]&.user }
  config.user_id = ->(user) { user&.id&.to_s }
  config.commands = %w[RenameNote ExportNotes]
end
```

The default `current_user` calls `current_user` of the controller. The default `user_id` calls
`id` of the user. `config.commands` has command classes, or their names as strings.

## Commands

A command is a subclass of `Scribe::Command`. The class macros give its catalog entry. The
method `call` does the work and gives the result of the run.

```ruby
class RenameNote < Scribe::Command
  id "note.rename"
  title "Rename the note"
  needs :note
  arguments type: "object", properties: { title: { type: "string", maxLength: 80 } }, required: ["title"]
  undoable
  scope { |context| "notes:#{context['note']}" }
  policy NotePolicy, :update?

  def call
    note = Note.find(context["note"])
    check_version!(note)
    before = note.attributes
    note.update!(title: arguments["title"])
    record(note, before, note.attributes)
    nil
  end
end
```

The macros are `id`, `title`, `section`, `aliases`, `keys`, `needs`, `arguments`, `step`,
`undoable`, `job`, `scope`, `allowed` and `policy`. `arguments` is a JSON Schema. The server
checks it with `json_schemer` before the run.

A step asks for one argument. Give its options with the method `options(step, q)`. It gives a
list of hashes with `label` and `value`, and optional `kind`, `description` and `preview`. The
server cuts the list into pages.

```ruby
class OpenNote < Scribe::Command
  id "note.open"
  title "Open a note"
  arguments type: "object", properties: { note: { type: "string" } }, required: ["note"]
  step :note, title: "Choose a note", source: :server, preview: true

  def options(_step, q)
    Note.where("title ILIKE ?", "%#{q}%").order(:id).map do |note|
      { label: note.title, value: note.id.to_s, kind: "Note", preview: { body: note.body } }
    end
  end

  def call = { href: "/notes/#{arguments['note']}" }
end
```

## The write wrapper and `record()`

Call `record(instance, before, after)` next to each write. With no `before`, the change is a
create. With no `after`, it is a delete. Scribe does not use Active Record callbacks for the
log, because bulk updates skip them.

A write of your own controllers joins the log with the concern `Scribe::CommandWrites`:

```ruby
class NotesController < ApplicationController
  include Scribe::CommandWrites
  scribe_commands only: %i[update destroy]

  def update
    note = Note.find(params[:id])
    scribe_check_version!(note)
    before = note.attributes
    note.update!(note_params)
    Scribe.record(note, before, note.attributes)
    render json: note
  end
end
```

A request with `X-Command` runs in one transaction. A 2xx answer keeps the writes and the log
row, and sets `X-Command-Seq`. Another answer rolls back all of it.

## The log tables and the migration

Each logged model needs an integer column `version`, not null, with the default 0. Include
`Scribe::Versioned` in the model. Each save moves `version` up by one.

`bin/rails scribe:install:migrations` copies the migration `create_scribe_tables`. It makes four
tables:

| Table                | Content                                                                |
| -------------------- | ---------------------------------------------------------------------- |
| `scribe_log_entries` | One row for each logged command, with its scope, group and undo state. |
| `scribe_changes`     | One row for each change, with `before`, `after` and the versions.      |
| `scribe_runs`        | The runs of the commands, with status and progress.                    |
| `scribe_replies`     | The first answer of a write with a client id, for a retry.             |

## Undo and reverters

Undo and redo write through a `Scribe::Reverter` of the model. The default reverter uses the
Active Record class of the model. To use your own code, register a reverter. It has five
methods: `find(id)`, `create(attributes)`, `update(id, attributes)`, `destroy(id)` and
`version(id)`.

```ruby
Scribe.config.register_reverter("note", NoteReverter.new)
```

## Jobs

The macro `job` makes a run an Active Job. The run answers 202, and the client polls it. In
`call`, use `progress(0.5)` to show the progress. Use `requeue` to continue in a new job.

```ruby
class ExportNotes < Scribe::Command
  id "export.notes"
  title "Export the notes"
  job

  def call
    progress(0.5)
    { count: Note.count }
  end
end
```

## Policy hooks

A command has one policy hook. The catalog lists only the commands that the hook allows. A run
checks the hook again, and a refusal gives 403. There are two forms:

- `allowed { |user, context| ... }` is a block. It must return `true` to allow.
- `policy NotePolicy, :update?` takes a Pundit policy class. Scribe calls
  `NotePolicy.new(user, context).update?`. The Pundit gem is not necessary.

## The search endpoint

`POST /search-results` searches the indexes of `config.search`. A Postgres index needs the
`pg_trgm` extension, and `vector` (pgvector) for a vector column. The strategies are `fts`,
`vector` and `hybrid`. The BM25 strategies are only in the Node server.

```ruby
Scribe.configure do |config|
  config.search = {
    "books" => {
      index: Scribe::Search::PostgresIndex.new(
        table: "books",
        strategy: "hybrid",
        schema: { searchable: %w[title author], facets: %w[genre], sortable: %w[year], vector: "embedding" }
      ),
      allowed: ->(user) { user.present? },
      filter: ->(user) { { field: "owner", op: "eq", value: user.id.to_s } }
    }
  }
end
```

The table has a text column `id`. `allowed` gives 403 when it returns false. `filter` gives a
filter that the server joins to the query filter with `and`.

For a faster `fts`, add a stored tsvector column in a migration. Then give its name as
`tsvector: "search"`.

```ruby
execute Scribe::Search::PostgresIndex.tsvector_column_sql(table: "books", fields: %w[title author])
```

## Scoped search tokens

`config.tokens` enables `POST /search-tokens`. `keys` can have `typesense`, `meilisearch`
(`{ key:, uid: }`) and `algolia`.

```ruby
config.tokens = {
  keys: { typesense: ENV["TYPESENSE_SEARCH_KEY"] },
  indexes: ["notes"],
  filter: ->(user) { { field: "owner", op: "eq", value: user.id.to_s } },
  allowed: ->(user, _provider, _index) { user.present? },
  ttl: 3600
}
```

The `filter` has only `eq` terms, joined with `and`. `ttl` is in seconds, and the default is 3600.

## Indexers

An indexer sends the documents of a model to a search engine. The engines are
`Scribe::Indexers::Typesense`, `Meilisearch`, `Algolia`, `Elasticsearch` (also OpenSearch) and
`Pinecone`. They call the REST API of the engine with `Net::HTTP`.

```ruby
Scribe.configure do |config|
  config.indexers = {
    "books" => Scribe::Indexer.new(
      engine: Scribe::Indexers::Typesense.new(url: ENV["TYPESENSE_URL"], api_key: ENV["TYPESENSE_ADMIN_KEY"], collection: "books"),
      map: ->(book) { { id: book.id, title: book.title, author: book.author } },
      batch_size: 100,
      source: -> { Book.all }
    )
  }
end

class Book < ApplicationRecord
  include Scribe::Indexed
  scribe_index "books"
end
```

`Scribe::Indexed` sends an upsert after each commit of a save, and a delete after a destroy.
`update_all` skips the callbacks, so run a reindex after a bulk update.

- `bin/rails scribe:reindex[books]` sends all the records again.
- `Scribe::ReindexJob.perform_later("books")` does the same in a job.
- In a job command, `indexer.reindex(Book.all) { |fraction| progress(fraction) }` shows the
  progress.
- `Scribe::Indexers::Pinecone` takes `embed:` and `text:` procs. Scribe ships no embedder.

## Test the server

`spec/dummy` is the conformance app of the protocol. The conformance suite runs it over HTTP.
See [conformance](../testing/conformance.md).
