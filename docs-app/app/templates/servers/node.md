# Node

`@scribe-ts/server` is the command server for Node. It uses no web framework. It uses the
[command protocol](protocol.md) on the Web `Request` and `Response`. A host adapter connects it
to Express, Fastify, Hono or Next.js.

## Create the server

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

This `defineCommand` comes from `@scribe-ts/server`. `@scribe-ts/palette` has a different
`defineCommand`. Both check the `id`. This one also refuses a command that has both `run` and `job`.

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

A step is `{ name, title, source: 'server' | 'search' | 'schema', index?, preview? }`. For the
source `server`, the `options` hook gives all options for the typed text. The server cuts them
into pages.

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

Each adapter serves the Scribe routes and has a write wrapper for the routes of your app.

### Express

```ts
import express from 'express'
import { scribe, scribeErrors, scribeWrites } from '@scribe-ts/express'

app.use('/scribe', scribe(server))
app.patch('/notes/:id', express.json(), scribeWrites(server), updateNote)
app.use(scribeErrors(server))
```

`scribeWrites` writes the log row before the answer goes out. So the route must send its answer
with one `res.end()`, as `res.json()` and `res.send()` do. `scribeErrors` changes a `StaleError`
of a route into 409 `stale`.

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

The `scribe` plugin has the option `mount` (default `/scribe`). `scribeWrites` adds hooks and a
`StaleError` handler to the scope that registers it.

### Hono

```ts
import { Hono } from 'hono'
import { scribe, scribeWrites } from '@scribe-ts/hono'

const app = new Hono()
app.all('/scribe/*', scribe(server))
app.patch('/notes/:id', scribeWrites(server), updateNote)
```

### Next.js

Use the Node.js runtime, because `record()` uses `AsyncLocalStorage`. The adapter does not
depend on `next`.

```ts
// app/scribe/[...path]/route.ts
import { scribeRoutes } from '@scribe-ts/next'
export const { GET, POST } = scribeRoutes(server)

// app/notes/[id]/route.ts
import { logged } from '@scribe-ts/next'
export const PATCH = logged(server, async request => updateNote(request))
```

## The write wrapper and `record()`

The wrapper opens a command from the [protocol headers](protocol.md). Call
`record(model, before, after)` next to each write. `before` is `null` for a create, and `after`
is `null` for a delete. An update keeps only the fields that changed. With no open command, for
example in a job or a console task, `record()` does nothing.

| Answer status  | The wrapper                                  |
| -------------- | -------------------------------------------- |
| 400 or more    | Rolls back the write.                        |
| Another status | Writes the log row and sets `X-Command-Seq`. |

Each logged record has a numeric `version` field. Each write adds one to it. In a command,
`checkVersion(model, row)` throws a `StaleError`, and so 409 `stale`, when `If-Match` names
another version.

For any host that uses the Web `Request` and `Response`, use `server.logged(request, handler)`.
`server.open(request)` gives the parts: `replay`, `run(fn)` and
`finish(status, body, contentType)`.

## The log tables and the migration

| Store                 | Use                                                                                                                                                |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `memoryStore()`       | Tests, demos and one-process hosts. Its rollback cannot roll back the writes of your app, so the server reverts the changes through the reverters. |
| `postgresStore(pool)` | Postgres. `pool` is a `pg` pool, or an object with `query()` and `connect()`.                                                                      |

For Postgres, run `LOG_MIGRATION` one time, or copy
`packages/server/migrations/0001_scribe_log.sql` into your migrations.

```ts
import pg from 'pg'
import { LOG_MIGRATION, postgresStore } from '@scribe-ts/server'

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
await pool.query(LOG_MIGRATION)
const store = postgresStore(pool)
```

| Table             | Content                                                           |
| ----------------- | ----------------------------------------------------------------- |
| `scribe_scopes`   | The last sequence number of each scope.                           |
| `scribe_commands` | One row for each logged command.                                  |
| `scribe_changes`  | One row for each change, with `before`, `after` and the versions. |
| `scribe_entries`  | The undo state of each history entry.                             |
| `scribe_replays`  | The first answer of a write with a client id, for a retry.        |

## Undo and reverters

Undo and redo write through the reverter of each model. A reverter reads and writes rows with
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

A command can be undone when it has `undoable: true` and writes through `record()`.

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

The runs are in the memory of the process.

| `jobs`       | The job                                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `background` | Starts at once in the process.                                                                                              |
| `poll`       | Does one step for each `GET` of the run. Use it where work after the answer can stop, for example in a serverless function. |

## Policy hooks

The server has no authentication. The `user` function of the config gives the user. The
command hook `allowed(user, context)` is the [policy hook](protocol.md).

```ts
defineCommand({
  id: 'admin.purge',
  title: 'Delete all notes',
  allowed: user => user?.id === 'ada',
  run: () => notes.clear(),
})
```

## The search endpoint

The `search` option serves `POST /search-results`. Each key is the name of an index.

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

| Field      | Meaning                                                                                  |
| ---------- | ---------------------------------------------------------------------------------------- |
| `provider` | Any `SearchProvider`. See [Postgres search](../search/postgres.md) for `postgresSearch`. |
| `schema`   | The fields that the client can use. The server refuses a query on another field.         |
| `allowed`  | Optional. `false` gives 403.                                                             |
| `filter`   | Optional. A policy filter that the server joins to the query with `and`.                 |

A policy filter can use a column that is not in the client `schema`, if the Postgres index
lists it in `filterable`.

## Scoped search tokens

The `tokens` option serves `POST /search-tokens`. The
[protocol page](protocol.md) gives the options.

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

## Indexers

An indexer sends the records of your app to a search engine. `defineIndexer` takes an engine, a
`map` function that makes the document of a record, and a `batchSize` (default 100).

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

- The engines are `typesenseEngine`, `meilisearchEngine`, `algoliaEngine`,
  `elasticsearchEngine` (also for OpenSearch) and `pineconeEngine`.
- `pineconeEngine` takes the `embed` and `text` functions of your app. Scribe has no model.
- The engines use `fetch` and an admin key. Use them only on the server.
- `reindex(source)` yields the progress from 0 to 1, so it can be the `job` of a command. The
  source has `count()` and `batches(size)`, an async iterable of arrays of records.
- For Postgres, `tsvectorColumnSql` is the indexer. See [Postgres search](../search/postgres.md).

## Test the server

The conformance suite runs the Node server on each host adapter. See
[conformance](../testing/conformance.md).
