# Search engines in Docker

`docker-compose.yml` starts the engines of the search conformance suite (ADR 0005). Each
container name starts with `scribe-hosted-`.

| Engine        | Image                                 | URL                      | Key                      |
| ------------- | ------------------------------------- | ------------------------ | ------------------------ |
| Typesense     | `typesense/typesense:30.2`            | `http://localhost:18108` | `scribe-test-key`        |
| Meilisearch   | `getmeili/meilisearch:v1.59.0`        | `http://localhost:17700` | `scribe-test-master-key` |
| Elasticsearch | `elasticsearch:9.5.7`                 | `http://localhost:19200` | none (security off)      |
| OpenSearch    | `opensearchproject/opensearch:3.10.1` | `http://localhost:19201` | none (security off)      |

The keys are for local tests only. The data is not kept: the containers write to `tmpfs` or to
their own layer.

## Run the suite against the engines

```bash
docker compose -f docker/docker-compose.yml up -d
TYPESENSE_URL=http://localhost:18108 \
MEILISEARCH_URL=http://localhost:17700 \
ELASTICSEARCH_URL=http://localhost:19200 \
OPENSEARCH_URL=http://localhost:19201 \
volta run --node 24.11.1 pnpm conformance
docker compose -f docker/docker-compose.yml down
```

Each engine runs only when its URL is set. Each entry of
`packages/conformance/suite/providers.d/` loads the books into its engine before the cases, and
deletes the index after them.

Elasticsearch and OpenSearch take 1 to 3 minutes to start. Each one uses a heap of 512 MB. If
Docker has less than 4 GB of memory, start one of them at a time:

```bash
docker compose -f docker/docker-compose.yml up -d typesense meilisearch elasticsearch
```

## Record the fixtures again

The unit tests of the adapters replay recorded answers. Set `SCRIBE_RECORD=1` for the
conformance run above, and each engine entry writes its fixture file in
`packages/<adapter>/tests/fixtures/`. Then format the fixtures:

```bash
npx prettier --write packages/*/tests/fixtures
```

Record again after a change to the requests of an adapter. A request with no recorded answer
stops the unit test with `No fixture for …`.
