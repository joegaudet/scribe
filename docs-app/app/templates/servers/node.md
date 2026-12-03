# Node

`@scribe-ts/server` is the command server for Node. It has no web framework. It speaks the
[command protocol](protocol.md) on the Web `Request` and `Response`. A host adapter connects it
to Express, Fastify, Hono or Next.js.

## Create the server

`createServer` takes the commands, the log store and a function that gives the user.

```ts
import { createServer, defineCommand, memoryStore, record } from '@scribe-ts/server'

export const server = createServer({
  store: memoryStore(),
  user: request => currentUser(request),
  reverters: { note: { find, put, remove } },
  commands: [
    defineCommand({
      id: 'note.rename',
      title: 'Rename the note',
      needs: ['note'],
      arguments: {
        type: 'object',
        properties: { title: { type: 'string', minLength: 1, maxLength: 80 } },
        required: ['title'],
      },
      undoable: true,
      run: async ({ args, context, checkVersion }) => {
        const before = await notes.find(context['note'])
        checkVersion('note', before)
        const after = await notes.update(before, { title: args['title'] })
        record('note', before, after)
      },
    }),
  ],
})
```

`defineCommand` here comes from `@scribe-ts/server`. It is not the function of
`@scribe-ts/palette`. Both functions check the `id`. This one also refuses a command that has
both `run` and `job`.

| Config option | Meaning                                                                     |
| ------------- | --------------------------------------------------------------------------- |
| `commands`    | The commands. Required.                                                     |
| `store`       | The command log. `memoryStore()` or `postgresStore(pool)`. Required.        |
| `user`        | A function of the `Request`. It gives the user (`{ id, name? }`) or `null`. |
| `reverters`   | The reverter of each logged model, for undo and redo.                       |
| `scope`       | The log scope of a write that has no scope in `X-Command`.                  |
| `mount`       | The mount path. The default is `/scribe`.                                   |
| `jobs`        | `background` (the default) or `poll`.                                       |
| `search`      | The indexes of `POST /search-results`.                                      |
| `tokens`      | The configuration of `POST /search-tokens`.                                 |

A command has `id`, `title`, `section`, `aliases`, `keys`, `needs`, `arguments` (a JSON Schema),
`steps`, `undoable`, `allowed`, `options`, `run` and `job`. The server checks the arguments with
Ajv before the command runs.

A step is `{ name, title, source: 'server' | 'search' | 'schema', index?, preview? }`. With the
source `server`, the `options` hook of the command gives all options for the typed text. The
server cuts them into pages.

```ts
defineCommand({
  id: 'note.open',
  title: 'Open a note',
  arguments: { type: 'object', properties: { note: { type: 'string' } }, required: ['note'] },
  steps: [{ name: 'note', title: 'Choose a note', source: 'server', preview: true }],
  options: ({ q }) =>
    notes
      .all()
      .filter(note => note.title.toLowerCase().includes(q.toLowerCase()))
      .map(note => ({
        label: note.title,
        value: note.id,
        kind: 'Note',
        preview: { body: note.body },
      })),
  run: ({ args }) => ({ href: `/notes/${args['note']}` }),
})
```

## Mount it on a host

Each adapter serves the Scribe routes. Each also has a write wrapper for the routes of your
own app.

### Express

```ts
import express from 'express'
import { scribe, scribeErrors, scribeWrites } from '@scribe-ts/express'

app.use('/scribe', scribe(server))
app.patch('/notes/:id', express.json(), scribeWrites(server), updateNote)
app.use(scribeErrors(server))
```

`scribeWrites` writes the log row before the answer goes out. The route must send its answer
with one `res.end()`. `res.json()` and `res.send()` do this. `scribeErrors` turns a
`StaleError` of a route into 409 `stale`.

### Fastify

```ts
import Fastify from 'fastify'
import { scribe, scribeWrites } from '@scribe-ts/fastify'

const app = Fastify()
await app.register(scribe, { server })
await app.register(async scope => {
  await scope.register(scribeWrites, { server })
  scope.patch('/notes/:id', updateNote)
})
```

The `scribe` plugin has the option `mount` (default `/scribe`). `scribeWrites` adds hooks to
the scope that registers it. It also sets an error handler for `StaleError`.

### Hono

```ts
import { Hono } from 'hono'
import { scribe, scribeWrites } from '@scribe-ts/hono'

const app = new Hono()
app.all('/scribe/*', scribe(server))
app.patch('/notes/:id', scribeWrites(server), updateNote)
```

### Next.js

Use the Node.js runtime. `record()` uses `AsyncLocalStorage`. The adapter does not depend on
`next`.

```ts
// app/scribe/[...path]/route.ts
import { scribeRoutes } from '@scribe-ts/next'
export const { GET, POST } = scribeRoutes(server)

// app/notes/[id]/route.ts
import { logged } from '@scribe-ts/next'
export const PATCH = logged(server, async request => updateNote(request))
```

## The write wrapper and `record()`

A write of your own app joins the log when it carries the `X-Command` header. The wrapper
opens a command from the headers. Then you call `record(model, before, after)` next to each
write. `before` is `null` for a create. `after` is `null` for a delete. An update keeps only the
fields that changed.

`record()` does nothing when no command is open, for example in a job or in a console task.
The wrapper ends the write:

- A status of 400 or more rolls the write back.
- Any other status writes the log row and sets `X-Command-Seq`.
- A retry with the same `X-Command-Client-Id` and user answers the first result.

Each logged record has a numeric `version` field. Each write moves it up by one. In a command,
`checkVersion(model, row)` throws a `StaleError` when `If-Match` names another version. The
error gives 409 `stale`.

`server.logged(request, handler)` is the wrapper for any host that uses the Web `Request` and
`Response`. `server.open(request)` gives the parts: `replay`, `run(fn)` and `finish(status,
body, contentType)`.

## The log tables and the migration

`memoryStore()` keeps the log in memory. It is for tests, demos and one-process hosts. Its
rollback cannot roll back the writes of your app. So the server reverts the recorded changes
through the reverters.

`postgresStore(pool)` keeps the log in Postgres. `pool` is a `pg` pool, or an object with
`query()` and `connect()`. Run `LOG_MIGRATION` once, or copy
`packages/server/migrations/0001_scribe_log.sql` into your own migrations.

```ts
import pg from 'pg'
import { LOG_MIGRATION, postgresStore } from '@scribe-ts/server'

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
await pool.query(LOG_MIGRATION)
const store = postgresStore(pool)
```

The migration makes five tables:

| Table             | Content                                                           |
| ----------------- | ----------------------------------------------------------------- |
| `scribe_scopes`   | The last sequence number of each scope.                           |
| `scribe_commands` | One row for each logged command.                                  |
| `scribe_changes`  | One row for each change, with `before`, `after` and the versions. |
| `scribe_entries`  | The undo state of each history entry.                             |
| `scribe_replays`  | The first answer of a write with a client id, for a retry.        |

## Undo and reverters

Undo and redo write through a reverter of each model. A reverter reads and writes rows with
the code of your app. The server chooses each new version.

```ts
reverters: {
  note: {
    find: id => notes.find(id) ?? null, // the row, or null
    put: row => notes.save(row),        // an insert or an update
    remove: id => notes.delete(id),
  },
}
```

A command that has `undoable: true` and writes through `record()` can be undone. An undo is
refused with 409 `stale` when a record is not at its logged version.

## Jobs

A command with `job` is a long command. A job is an async generator. Each `yield` gives the
progress, from 0 to 1. The return value is the result.

```ts
defineCommand({
  id: 'note.export',
  title: 'Export the notes',
  job: async function* () {
    yield 0.5
    return { count: await notes.count() }
  },
})
```

The run answers 202. With `jobs: 'background'`, the job starts at once in the process. With
`jobs: 'poll'`, the server moves the job one step for each `GET` of the run. Use `poll` where
work after the answer can stop, for example in a serverless function. The runs live in the
memory of the process.

## Policy hooks

The server ships no authentication. The `user` function of the config gives the user. A command
has the hook `allowed(user, context)`. The catalog lists only the commands that the hook allows.
A run checks the hook again, and a refusal gives 403.

```ts
defineCommand({
  id: 'admin.purge',
  title: 'Delete all notes',
  allowed: user => user?.id === 'ada',
  run: () => notes.clear(),
})
```

## The search endpoint

The `search` option serves `POST /search-results`. Each key is the name of an index. A value has
a `provider`, a `schema` and two optional hooks.

```ts
import { postgresSearch } from '@scribe-ts/server'

const schema = { searchable: ['title', 'author'], facets: ['genre'], sortable: ['year'] }

createServer({
  // …
  search: {
    books: {
      provider: postgresSearch({
        pool,
        indexes: {
          books: {
            table: 'books',
            strategy: 'fts',
            schema: { ...schema, filterable: ['owner'] },
          },
        },
      }),
      schema,
      allowed: user => user !== null,
      filter: user => ({ field: 'owner', op: 'eq', value: user?.id ?? '' }),
    },
  },
})
```

The `provider` is any `SearchProvider`. The `schema` lists the fields that the client can use.
The server refuses a query on another field. `allowed` gives 403 when it returns `false`. `filter`
gives a filter that the server joins to the query with `and`. A policy filter can use a
column that the client `schema` does not have, if the Postgres index lists it in `filterable`. See
[Postgres search](../search/postgres.md) for `postgresSearch`.

## Scoped search tokens

The `tokens` option serves `POST /search-tokens` for Typesense, Meilisearch and Algolia.

```ts
createServer({
  // …
  tokens: {
    keys: {
      typesense: process.env.TYPESENSE_SEARCH_KEY,
      meilisearch: { key: process.env.MEILI_SEARCH_KEY, uid: process.env.MEILI_KEY_UID },
      algolia: process.env.ALGOLIA_SEARCH_KEY,
    },
    indexes: ['books'],
    filter: user => ({ field: 'owner', op: 'eq', value: user?.id ?? '' }),
    allowed: user => user !== null,
    ttl: 3600,
  },
})
```

The `filter` of a token has only `eq` terms, joined with `and`. `ttl` is the life of a token in
seconds. The default is 3600. `keys` has the search key of each provider. Keep each key on the
server.

## Indexers

An indexer sends the records of your app to a search engine. `defineIndexer` takes an engine, a
function `map` that makes the document of a record, and a `batchSize` (default 100).

```ts
import { defineCommand, defineIndexer, typesenseEngine } from '@scribe-ts/server'

const books = defineIndexer({
  engine: typesenseEngine({
    url: process.env.TYPESENSE_URL,
    apiKey: process.env.TYPESENSE_ADMIN_KEY,
    collection: 'books',
  }),
  map: book => ({ id: book.id, title: book.title, author: book.author }),
})

await books.upsert([book])
await books.delete([book.id])

defineCommand({
  id: 'books.reindex',
  title: 'Reindex the books',
  job: () =>
    books.reindex({ count: () => db.books.count(), batches: size => db.books.batches(size) }),
})
```

The engines are `typesenseEngine`, `meilisearchEngine`, `algoliaEngine`, `elasticsearchEngine`
(also for OpenSearch) and `pineconeEngine`. `pineconeEngine` takes the functions `embed` and `text` of
your app, because Scribe ships no model. The engines use `fetch` and an admin key, so they run only
on the server.

`reindex(source)` yields the progress from 0 to 1. So it is the `job` of a command. The source
has `count()` and `batches(size)`, an async iterable of arrays of records.

For Postgres, `tsvectorColumnSql` is the indexer. See [Postgres search](../search/postgres.md).

## Test the server

The conformance suite runs the Node server on each host adapter. See
[conformance](../testing/conformance.md).
