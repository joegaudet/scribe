# Installation

Scribe has npm packages, a gem, two Python wheels and a Composer package. Install only the
parts that your app uses.

## Status

No Scribe package is released yet. The names below come from the manifests of the repository.
The commands work after the first release.

## The npm packages

Use an Ember app with Ember 6.12 or later and `@glimmer/component` 2 or later.

| Package                      | Use it for                                                              |
| ---------------------------- | ----------------------------------------------------------------------- |
| `@scribe-ts/core`            | `defineScribe`, `defineIndex`, the query model and the types.           |
| `@scribe-ts/ember`           | `<Search>`, `searchResource`, `searchQueryParams` and `pushHits`.       |
| `@scribe-ts/palette`         | The palette, `defineCommand`, `commandContext`, the undo stack.         |
| `@scribe-ts/commands-client` | The client of the command protocol. The palette needs it for a server.  |
| `@scribe-ts/protocol`        | The types and the header names of the protocol.                         |
| `@scribe-ts/test-support`    | The harnesses, `FakeSearchProvider` and `FakeCommandServer`.            |
| `@scribe-ts/conformance`     | The test suites for new adapters and servers. Most apps do not need it. |

```bash
pnpm add @scribe-ts/core @scribe-ts/ember @scribe-ts/palette
pnpm add -D @scribe-ts/test-support
```

`@scribe-ts/ember` has an optional peer dependency, `@warp-drive/core` 5.9 or later. You need
it only for `pushHits`. Both Ember packages use `@ember-joinery/ember` for their parts.

Add one package for each search provider:

| Provider                  | Package                    |
| ------------------------- | -------------------------- |
| Typesense                 | `@scribe-ts/typesense`     |
| Meilisearch               | `@scribe-ts/meilisearch`   |
| Algolia                   | `@scribe-ts/algolia`       |
| Elasticsearch, OpenSearch | `@scribe-ts/elasticsearch` |
| Postgres (server route)   | `@scribe-ts/postgres`      |
| Postgres (PostgREST)      | `@scribe-ts/postgrest`     |
| In-browser index          | `@scribe-ts/local`         |
| Pinecone                  | `@scribe-ts/pinecone`      |

## The Node server

`@scribe-ts/server` is the command server for Node. It has the commands, the log, the search
route, the scoped key route and the indexers. It needs no web framework. Add a host adapter for
your framework:

| Framework | Package              | Peer dependency |
| --------- | -------------------- | --------------- |
| Express   | `@scribe-ts/express` | `express` 4.21+ |
| Fastify   | `@scribe-ts/fastify` | `fastify` 5+    |
| Hono      | `@scribe-ts/hono`    | `hono` 4+       |
| Next.js   | `@scribe-ts/next`    | `next` 15+      |

```bash
pnpm add @scribe-ts/server @scribe-ts/express
```

`pg` 8 or later is an optional peer dependency of `@scribe-ts/server`. Add it when you use
`postgresStore` or `postgresSearch`.

## The Rails gem

The gem is `scribe-rails`. It needs Ruby 3.3 or later, and Rails 7.1 or later (below 9).

```ruby
# Gemfile
gem "scribe-rails"
```

## The Python wheels

There are two wheels. Both need Python 3.11 or later.

| Wheel            | Needs                                           |
| ---------------- | ----------------------------------------------- |
| `scribe-django`  | `django` 4.2+, `jsonschema` 4.21+               |
| `scribe-fastapi` | `fastapi` 0.121+, `jsonschema`, `sqlalchemy` 2+ |

```bash
pip install scribe-django
pip install scribe-fastapi
```

The Postgres search of both wheels uses the `psycopg` 3 driver. Install it in your app.

## The Composer package

The package is `joegaudet/scribe-laravel`. It needs PHP 8.2 or later and Laravel 11 or 12.
It is not `knuckleswtf/scribe`.

```bash
composer require joegaudet/scribe-laravel
```

## The next step

Follow the [quick start](quick-start.md) to build a search box and a palette.
