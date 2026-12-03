# Providers

A provider is an object that implements `SearchProvider` of `@scribe-ts/core`. Each provider
has a `name`, a list `supports`, `search()` and `multiSearch()`. Each package below exports one
factory function. You give the result to `defineScribe`.

```ts
import { defineScribe } from '@scribe-ts/core'
import { typesense } from '@scribe-ts/typesense'

export const scribe = defineScribe({
  books: typesense({ baseUrl: 'https://search.example.com', apiKey: searchKey }),
})
```

## What the options share

- Each adapter except `local` calls the REST API of its service with `fetch`. No adapter uses
  an SDK.
- The `fetch` option replaces the global `fetch`. A test gives a recorded response in it.
  `local` has no `fetch` option.
- `typesense`, `meilisearch`, `algolia`, `elasticsearch` and `pinecone` take `baseUrl`. It can
  be the URL of a proxy on your server. Then the browser needs no key. `postgres` and
  `postgrest` take `url`.
- `typesense`, `meilisearch` and `algolia` take `apiKey`. It can be a function. It gives a
  [scoped key](../servers/protocol.md) that your server mints, and the adapter calls it for
  each request.
- `typesense`, `meilisearch`, `elasticsearch`, `local` and `pinecone` take `embed`. It is a
  function `(text) => Promise<number[]>`. Scribe ships no embedding model.
- A query that needs a feature that the adapter lacks gets a `SearchError` of the kind
  `unsupported`.

## The declared features

`supports` lists the features that the adapter declares. The search suite runs a case only when
the provider declares each feature of that case.

| Provider           | text | facets | highlight | typo | sort          | filters | vector | hybrid |
| ------------------ | ---- | ------ | --------- | ---- | ------------- | ------- | ------ | ------ |
| `typesense`        | yes  | yes    | yes       | yes  | yes           | yes     | yes    | yes    |
| `meilisearch`      | yes  | yes    | yes       | no   | yes           | yes     | yes    | yes    |
| `algolia`          | yes  | yes    | yes       | yes  | with replicas | no      | no     | no     |
| `elasticsearch`    | yes  | yes    | yes       | yes  | yes           | yes     | yes    | yes    |
| `postgres`         | yes  | yes    | yes       | yes  | yes           | yes     | option | option |
| `postgrest`        | yes  | yes    | yes       | yes  | yes           | yes     | no     | no     |
| `local` Orama      | yes  | yes    | yes       | yes  | yes           | yes     | yes    | yes    |
| `local` MiniSearch | yes  | yes    | yes       | yes  | yes           | yes     | no     | no     |
| `pinecone`         | no   | no     | no        | no   | no            | yes     | yes    | no     |

`algolia` declares no `filters`, although its adapter translates a filter to the `filters`
syntax of Algolia. Algolia refuses some filter trees. For example, it refuses an OR of a facet
filter and a numeric filter.

## Typesense

Package `@scribe-ts/typesense`. Factory `typesense(options)`. The provider name is `typesense`.

| Option        | Meaning                                                                 |
| ------------- | ----------------------------------------------------------------------- |
| `baseUrl`     | The Typesense URL, or the URL of a proxy. Required.                     |
| `apiKey`      | A search key, or a function that gives a scoped key.                    |
| `queryBy`     | The fields to search for each collection. `query.fields` replaces them. |
| `vectorField` | The `float[]` field with the vectors. The default is `embedding`.       |
| `embed`       | Gives the vector of a semantic query that has no `semantic.vector`.     |
| `alpha`       | The weight of the vector rank in a hybrid search. The default is `0.3`. |
| `fetch`       | A replacement for the global `fetch`.                                   |

The query `{ typo: false }` sets `num_typos` to 0. A query with `semantic` and typed words is a
hybrid search. `semantic.ratio` replaces `alpha`.

## Meilisearch

Package `@scribe-ts/meilisearch`. Factory `meilisearch(options)`. The provider name is
`meilisearch`.

| Option          | Meaning                                                                 |
| --------------- | ----------------------------------------------------------------------- |
| `baseUrl`       | The Meilisearch URL, or the URL of a proxy. Required.                   |
| `apiKey`        | A search key or a tenant token, or a function that gives one.           |
| `embedder`      | The name of the embedder for vector search. The default is `default`.   |
| `embed`         | Gives the vector of a semantic query that has no `semantic.vector`.     |
| `semanticRatio` | The weight of semantic search in a hybrid search. The default is `0.5`. |
| `fetch`         | A replacement for the global `fetch`.                                   |

Typo tolerance is an index setting of Meilisearch. One search cannot disable it. So the
adapter does not declare `typo`, and the query `{ typo: false }` gets `unsupported`.

## Algolia

Package `@scribe-ts/algolia`. Factory `algolia(options)`. The provider name is `algolia`.

| Option     | Meaning                                                                         |
| ---------- | ------------------------------------------------------------------------------- |
| `appId`    | The application ID. The default `baseUrl` is `https://{appId}-dsn.algolia.net`. |
| `apiKey`   | A search key or a secured key, or a function that gives one.                    |
| `baseUrl`  | The Algolia host, or the URL of a proxy.                                        |
| `replicas` | The replica index of each sort, for each index. See below.                      |
| `fetch`    | A replacement for the global `fetch`.                                           |

Algolia sorts with replica indexes. The adapter declares `sort` only when you give `replicas`.
The key of a sort is `'<field>:<asc|desc>'`. A query with another sort gets `unsupported`.

```ts
algolia({
  appId: 'APP_ID',
  apiKey: searchKey,
  replicas: { books: { 'year:desc': 'books_year_desc' } },
})
```

A query with `semantic` gets `unsupported`, because Algolia has no vector search here.

## Elasticsearch and OpenSearch

Package `@scribe-ts/elasticsearch`. Factory `elasticsearch(options)`. The `flavor` option
selects the engine. The provider name is the flavor: `elasticsearch` or `opensearch`.

| Option          | Meaning                                                                           |
| --------------- | --------------------------------------------------------------------------------- |
| `baseUrl`       | The URL of a proxy on your server. Required.                                      |
| `flavor`        | `elasticsearch` (the default) or `opensearch`. `opensearch` sends the k-NN query. |
| `fields`        | The fields to search for each index. `query.fields` replaces them.                |
| `keywordFields` | The keyword field of a text field, for example `{ author: 'author.keyword' }`.    |
| `vectorField`   | The vector field. The default is `embedding`.                                     |
| `embed`         | Gives the vector of a semantic query that has no `semantic.vector`.               |
| `semanticRatio` | The weight of the vector score in a hybrid search. The default is `0.5`.          |
| `fetch`         | A replacement for the global `fetch`.                                             |

The adapter sends no key, because Elasticsearch has no safe browser key. Give the URL of a
proxy that adds the credentials.

## Postgres

Package `@scribe-ts/postgres`. Factory `postgres(options)`. The provider name is `postgres`.
The adapter calls `POST /search-results` of a Scribe server. The server runs the SQL.
[The Postgres page](postgres.md) has the strategies.

| Option     | Meaning                                                                  |
| ---------- | ------------------------------------------------------------------------ |
| `url`      | The mount path of the Scribe routes, for example `/scribe`. Required.    |
| `fetch`    | A replacement for the global `fetch`.                                    |
| `headers`  | Extra headers, for example a CSRF token.                                 |
| `supports` | The features of the indexes on the server. The default is the `fts` set. |

The default `supports` has no `vector` and no `hybrid`. Add them when the server index uses the
`vector` or `hybrid` strategy. The adapter has no `embed` option: give `semantic.vector` in the
query.

## PostgREST

Package `@scribe-ts/postgrest`. Factory `postgrest(options)`. The provider name is
`postgrest`. The adapter calls the SQL function `scribe_search` through PostgREST, for example
the Neon Data API or Supabase.

| Option     | Meaning                                                                  |
| ---------- | ------------------------------------------------------------------------ |
| `url`      | The PostgREST root, for example `https://<project>.supabase.co/rest/v1`. |
| `fetch`    | A replacement for the global `fetch`.                                    |
| `headers`  | For example `apikey` and `Authorization: Bearer <jwt>`.                  |
| `schema`   | The schema of the function. The adapter sends it as `Content-Profile`.   |
| `function` | The name of the function. The default is `scribe_search`.                |

The package exports `SEARCH_MIGRATION`, the SQL of the function. The function has the `fts`
strategy only, so it has no vector search.

## Local

Package `@scribe-ts/local`. Factory `local(options)`. The provider name is `local`. See
[the in-browser index](in-browser-index.md).

| Option    | Meaning                                                  |
| --------- | -------------------------------------------------------- |
| `engine`  | `orama` or `minisearch`. Required.                       |
| `indexes` | The indexes by name. Each has a `schema` and the `docs`. |
| `embed`   | Makes the query vector when `semantic` has no `vector`.  |

The provider indexes the documents at the first search.

## Pinecone

Package `@scribe-ts/pinecone`. Factory `pinecone(options)`. The provider name is `pinecone`.
Pinecone has vectors only, so the adapter declares `vector` and `filters`.

| Option       | Meaning                                                                         |
| ------------ | ------------------------------------------------------------------------------- |
| `baseUrl`    | The URL of a proxy. The adapter sends `POST {baseUrl}/{index}/query`. Required. |
| `embed`      | Gives the vector of the typed words.                                            |
| `apiVersion` | The `X-Pinecone-Api-Version` header. The default is `2026-07`.                  |
| `fetch`      | A replacement for the global `fetch`.                                           |

Without `embed`, a query needs `semantic.vector`. A query with `facets` or `sort` gets
`unsupported`. Hits have no highlights. `total` is the number of matches that Pinecone returned,
and `totalExact` is `false`. Pinecone has no offset, so page `n` asks for `n` pages of matches.
