# The command protocol

Every Scribe server speaks the same protocol. The palette and the commands client use it. This
page is a short guide for a reader. The contract is
[docs/protocol.md](https://github.com/joegaudet/scribe/blob/main/docs/protocol.md). The
`@scribe-ts/protocol` package has the same types in TypeScript. Read the contract when you
write a server or a client.

## The format

All bodies are JSON:API documents with the media type `application/vnd.api+json`. All routes
are below a mount path that you choose, for example `/scribe`.

| Method | Route                    | Answer                                          |
| ------ | ------------------------ | ----------------------------------------------- |
| GET    | `/commands`              | 200, the commands that the user may run         |
| GET    | `/commands/{id}/options` | 200, one page of options for one step           |
| POST   | `/command-runs`          | 201 (done or failed) or 202 (queued or running) |
| GET    | `/command-runs/{id}`     | 200, the run                                    |
| GET    | `/history-entries`       | 200, one page of history, newest first          |
| POST   | `/undos`                 | 201, the history entry after the undo           |
| POST   | `/redos`                 | 201, the history entry after the redo           |
| POST   | `/search-results`        | 200, one result for each search                 |
| POST   | `/search-tokens`         | 201, a scoped search key                        |

A server that has no search index, or no token configuration, does not need the last two
routes. The search routes are in the contract as well.

## A run

The body of `POST /command-runs` has the `command`, its `arguments` and its `context`. The
server checks these things in this order:

1. The command exists. If not, the answer is 404 `not-found`.
2. The policy hook allows the user. If not, 403 `forbidden`.
3. The context has each key of `needs`. If not, 422 `invalid-arguments`.
4. The arguments match the JSON Schema of the command. If not, 422 `invalid-arguments`.
5. The headers are well formed. If not, 400 `bad-header`.

A fast command answers 201. A job answers 202 with the status `queued` or `running`. The client
polls `GET /command-runs/{id}` until the status is `done` or `failed`.

## The headers

| Header                | Where    | Meaning                                                             |
| --------------------- | -------- | ------------------------------------------------------------------- |
| `X-Command`           | request  | `<id>` or `<id>; scope=<kind>:<number>`. The scope is a log scope.  |
| `X-Command-Group`     | request  | A UUID. Commands with the same group are one history entry.         |
| `X-Command-Client-Id` | request  | A UUID. A retry with the same id and user answers the first result. |
| `If-Match`            | request  | The version of the record, as `2`, `"2"`, `W/"2"` or `*`.           |
| `X-Command-Seq`       | response | The sequence number of the log row of a logged write.               |

A write of your own app can carry these headers. The write wrapper of each server reads them
and writes the log. [The server pages](node.md) show the wrapper of each stack.

## The log and undo

A server keeps one log row for each logged command. It keeps one change row for each record that
the command wrote. A change row has the values before and after, and the version before and
after. A history entry is a group of commands.

An undo reverts all commands of the group, newest change first. A redo applies them again. Two
errors can refuse an undo:

- 409 `stale`: a record is not at its logged version. The error has `meta` with the `actor`,
  the `seq` and the `version` of the newer write.
- 409 `not-writable`: the entry is already undone. For a redo, the entry is not undone.

The history route needs `filter[scope]`. A run answers no id of its history entry. The client
finds the entry in the history of the scope with `findEntry`.

## Error codes

| Status | Code                | When                                                        |
| ------ | ------------------- | ----------------------------------------------------------- |
| 400    | `bad-header`        | A protocol header is malformed.                             |
| 403    | `forbidden`         | The policy hook refuses the user.                           |
| 404    | `not-found`         | No such command, run, history entry, index or provider.     |
| 409    | `stale`             | A record is newer than the version that the request names.  |
| 409    | `not-writable`      | The server cannot do the undo or redo now.                  |
| 422    | `invalid-arguments` | The arguments, the context or a search query are not valid. |
| 422    | `unsupported`       | The search query needs a feature that the index lacks.      |
| 500    | `command-failed`    | A synchronous command failed.                               |

## Scoped search tokens

A hosted search engine needs a key in the browser. A scoped key limits what the browser can
read. The server mints it from a search key of the engine and the policy filter of the user.
`POST /search-tokens` works for Typesense, Meilisearch and Algolia.

```json
{ "data": { "type": "search-tokens", "attributes": { "provider": "typesense", "index": "books" } } }
```

The answer has the `token` and `expiresAt`. The token has the filter of the policy hook in it,
for example `owner = ada`. The client cannot remove that filter. A provider or an index that the
server does not know gives 404. A user that the policy refuses gives 403.

Give the adapter a function for `apiKey`. The adapter calls it for each request, so keep the
token until `expiresAt`:

```ts
import { typesense } from '@scribe-ts/typesense'

let cached: { token: string; expiresAt: number } | undefined

async function mintKey(): Promise<string> {
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token
  const response = await fetch('/scribe/search-tokens', {
    method: 'POST',
    headers: { 'content-type': 'application/vnd.api+json', accept: 'application/vnd.api+json' },
    body: JSON.stringify({
      data: { type: 'search-tokens', attributes: { provider: 'typesense', index: 'books' } },
    }),
  })
  const { data } = await response.json()
  cached = { token: data.attributes.token, expiresAt: Date.parse(data.attributes.expiresAt) }
  return cached.token
}

export const books = typesense({ baseUrl: 'https://search.example.com', apiKey: mintKey })
```

## The conformance app

Each server ships a small app with the commands of the contract. A notes model, two users and
a reset route are part of it. The conformance suite runs against that app over HTTP. See
[conformance](../testing/conformance.md).

## Your stack

| Stack   | Page                  | Define a command with           | Write wrapper                       |
| ------- | --------------------- | ------------------------------- | ----------------------------------- |
| Node    | [Node](node.md)       | `defineCommand()`               | `scribeWrites`, `logged`            |
| Rails   | [Rails](rails.md)     | a subclass of `Scribe::Command` | `Scribe::CommandWrites`             |
| Django  | [Django](django.md)   | the `@command` decorator        | `logged_write`, `CommandWriteMixin` |
| FastAPI | [FastAPI](fastapi.md) | the `@command` decorator        | the `scribe.write` dependency       |
| Laravel | [Laravel](laravel.md) | a subclass of `Command`         | the middleware `scribe.command`     |
