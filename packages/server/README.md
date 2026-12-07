# @scribe-ts/server

The framework-free Scribe command server for Node. It speaks the command protocol
([docs/protocol.md](../../docs/protocol.md)) on the Web `Request` and `Response`. The host
adapters `@scribe-ts/express`, `@scribe-ts/fastify`, `@scribe-ts/hono` and `@scribe-ts/next`
call its `fetch`.

```ts
import { createServer, defineCommand, memoryStore, record } from '@scribe-ts/server'

export const server = createServer({
  store: memoryStore(), // or postgresStore(pool)
  user: request => currentUser(request), // the host gives the user (ADR 0012)
  reverters: { note: { find, put, remove } }, // undo and redo write through the host code
  commands: [
    defineCommand({
      id: 'note.rename',
      title: 'Rename the note',
      needs: ['note'],
      arguments: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] },
      undoable: true,
      run: async ({ args, context, checkVersion }) => {
        const before = await notes.find(context.note)
        checkVersion('note', before) // If-Match: a newer record gives 409 stale
        const after = await notes.update(before, { title: args.title })
        record('note', before, after) // the change row of the log (ADR 0010)
      },
    }),
  ],
})
```

## What it does

- The catalog, step options in pages, runs, and the policy hook `allowed(user, context)`.
- JSON Schema checks of the arguments with Ajv (draft 2020-12).
- Jobs: a command with `job` (an async generator that yields the progress) answers 202. The
  option `jobs: 'poll'` moves a job one step for each GET of the run. Use it in a serverless
  function, where work after the answer can stop. The runs are in the memory of the process.
- The command log: `record(model, before, after)` next to each write of the host. `before` is
  null for a create, and `after` is null for a delete. With no open command, it does nothing.
- Undo and redo of a history entry (a group), newest change first, through the `Reverter` of
  each model. A record that is not at its logged version refuses the undo with 409 `stale`.
- The write wrapper for the routes of the host: `server.logged(request, handler)`, and the
  middleware of each host adapter. It reads `X-Command`, `X-Command-Group`,
  `X-Command-Client-Id` and `If-Match`, and sets `X-Command-Seq`.
- `POST /search-results` for the indexes of the host, and `POST /search-tokens` (scoped keys
  for Typesense, Meilisearch and Algolia, ADR 0002).

## Search

`postgresSearch({ pool, indexes })` is a search provider on Postgres tables, for
`POST /search-results`. The strategies are `fts`, `vector`, `hybrid` and `bm25-paradedb`
(ADR 0003, ADR 0020). `tsvectorColumnSql()` adds a stored tsvector column with a GIN index.

## Indexers

`defineIndexer({ engine, map, batchSize })` sends the records of the host to a search engine:
`upsert`, `delete`, and `reindex`, which is also the `job` of a command. The engines are
`typesenseEngine()`, `meilisearchEngine()`, `algoliaEngine()`, `elasticsearchEngine()` (also
OpenSearch) and `pineconeEngine()` (with the `embed()` of the host). They use `fetch` and an
admin key, so they run only on the server. For Postgres, `tsvectorColumnSql()` is the indexer.

## The store

`memoryStore()` keeps the log in memory. Its rollback cannot roll back the writes of the host,
so on a failed write the server reverts the recorded changes through the reverters.

## The conformance app

`tests/conformance/app.ts` is the conformance app of docs/protocol.md. It is a test app: the
package does not export it, and `X-Test-User` and `POST /test/reset` exist only there.
`tests/conformance/start.ts` starts it on one host for `pnpm conformance`.

Part of [Scribe](https://ember-workbench.dev/scribe/). Not released yet.
