# Conformance

Scribe has two conformance suites in `@scribe-ts/conformance`. The search suite checks search
adapters. The command suite checks command servers over HTTP, in any language. A new adapter or
server joins a suite when you add one file. You edit no other file.

## Add a search adapter

A search adapter implements `SearchProvider` of `@scribe-ts/core`. The search suite runs each
case against each provider of `packages/conformance/suite/providers.d/`. Add one file there. The
default export is a `ProviderEntry`.

```ts
import { local } from '../../../local/src/index.ts'
import { BOOKS, BOOKS_SCHEMA, type ProviderEntry } from '../../src/index.ts'

export default {
  name: 'local (orama)',
  make: () => local({ engine: 'orama', indexes: { books: { schema: BOOKS_SCHEMA, docs: BOOKS } } }),
} satisfies ProviderEntry
```

| Field      | Meaning                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------ |
| `name`     | The name in the test output.                                                                     |
| `requires` | Environment variables, for example `TYPESENSE_URL`. The provider runs only when each one is set. |
| `timeout`  | Seconds for `setup` and for each case. The default is 60.                                        |
| `setup`    | Loads `BOOKS` into the index `books` of the engine. It runs once, before the cases.              |
| `make`     | Gives the provider. It runs after `setup`.                                                       |
| `teardown` | Deletes what `setup` made. It runs once, after the cases.                                        |

These rules apply:

- `make()` must not call the network. The suite reads `supports` of the provider when it
  collects the cases.
- A case runs only when the provider declares each feature of that case. The suite does not
  skip a case. It does not register it.
- A file with no default export is a helper module, and the suite does not run it.
- A real engine needs `requires`, so the suite runs it only where the URL of the engine is set.
  Unit tests of the adapter use recorded fixtures and the `fetch` option.
- The data set is `BOOKS` and the schema is `BOOKS_SCHEMA`. Each book has a vector `embedding`.
  The vector cases send `semantic.vector`, so no provider needs `embed()` in the suite.

Run the suite from the root of the repository:

```bash
volta run --node 24.11.1 pnpm conformance
```

## Add a command server

A command server speaks the [command protocol](../servers/protocol.md). The command suite runs
each case against each server of `packages/conformance/servers.d/`. Add one JSON file there.

```json
{
  "name": "node-express",
  "kind": "http",
  "url": "http://127.0.0.1:4100/scribe",
  "start": "node packages/server/tests/conformance/start.ts express 4100",
  "cwd": ".",
  "tokens": true
}
```

| Field      | Meaning                                                                                                              |
| ---------- | -------------------------------------------------------------------------------------------------------------------- |
| `name`     | The name in the test output.                                                                                         |
| `kind`     | `in-process` (only the fake server) or `http`.                                                                       |
| `url`      | The mount path of the Scribe routes.                                                                                 |
| `start`    | The shell command that starts the server. It runs in `cwd`, relative to the repository root.                         |
| `env`      | Extra environment variables for `start`.                                                                             |
| `timeout`  | Seconds to wait for the first answer of `GET <url>/commands`. The default is 60.                                     |
| `requires` | Environment variables. The server runs only when each one is set.                                                    |
| `search`   | `{ "features": [...] }`. The server has `POST /search-results`. The suite runs the search cases with these features. |
| `tokens`   | `true`. The server has `POST /search-tokens`. The suite runs the token cases.                                        |

Without `search` or `tokens`, the suite runs only the command cases.

The suite starts the server with `start`, and it waits until `GET <url>/commands` answers. Before
each case, it calls `POST /test/reset`. At the end, it stops the process group.

## Ship the conformance app

The suite needs a server with a known state. Each server ships a small app for this. The
contract of the app is in `docs/protocol.md`. It has:

- A `note` model with `id`, `title`, `body` and `version`, and three seed rows.
- The commands `nav.home`, `note.create`, `note.rename`, `note.delete`, `note.open`,
  `note.export` and `admin.purge`.
- Two users. The header `X-Test-User` selects `ada` or `bob`. With no header, the user is
  `ada`. `bob` may not run `admin.purge`.
- The route `POST /test/reset`. It puts the store and the log back to the seed rows.

`X-Test-User` and `POST /test/reset` must exist only in the conformance app. They must not be
in the package that you release.

A server with `search` also has the index `books`, with the `BOOKS` data set. A server in
another language reads it from `packages/conformance/fixtures/books.json`. A server with
`tokens` also configures the keys of the protocol for Typesense, Meilisearch and Algolia.

Each server uses a fixed port: Node 4100 (Express), 4105 (Fastify), 4106 (Hono), 4108 (Next.js)
and 4109 (Postgres); Rails 4101, Django 4102, FastAPI 4103 and Laravel 4104. Two runs of
`pnpm conformance` at the same time collide on these ports.

## The fake server and the suite

`FakeCommandServer` of `@scribe-ts/test-support` has the entry `fake.json`, with the kind
`in-process`. It is the reference for the protocol. Look at `fake-command-server/` in
`@scribe-ts/test-support` when the contract is not clear.

The suite exports its parts. Use them in your own tests: `commandCases`, `searchCases`,
`searchEndpointCases`, `tokenCases`, `endpointProvider` and `httpClient`.
