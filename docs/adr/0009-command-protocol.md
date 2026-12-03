# 0009: The command protocol is JSON:API

## Status

Accepted (M0, 2026-12-03). [docs/protocol.md](../protocol.md) is the contract.

## Decision

Resource types:

| Type              | Routes                                                                 |
| ----------------- | ---------------------------------------------------------------------- |
| `commands`        | `GET /commands?filter[context]=…` (the catalog)                        |
| `command-options` | `GET /commands/{id}/options?filter[step]=…&filter[q]=…&page[cursor]=…` |
| `command-runs`    | `POST /command-runs`, `GET /command-runs/{id}` (jobs)                  |
| `history-entries` | `GET /history-entries?filter[scope]=…&page[cursor]=…`                  |
| `undos`, `redos`  | `POST /undos`, `POST /redos` with the history entry                    |
| `search-tokens`   | `POST /search-tokens` (ADR 0002)                                       |

- A `command-runs` resource has `status` (`queued`, `running`, `done`, `failed`), `progress`
  and `result`. A fast command answers `201` with `done`. A long command answers `202`.
- Writes from the client carry the same headers as Casefleet: `X-Command: <id>;
scope=<kind>:<id>`, `X-Command-Group`, `X-Command-Client-Id`, and `If-Match`.
- A stale write answers `409` with a JSON:API error whose `code` is `stale` and whose `meta`
  has the actor, the sequence and the version.
- A retry with the same client id answers `200` with the first result. It applies nothing.
- The arguments of a run are checked against the JSON Schema of the command (ADR 0011).
- The response has `X-Command-Seq` for a logged write.

## Consequences

- One HTTP conformance suite checks all six servers.
- M0 did not write an OpenAPI file. `docs/protocol.md` and the conformance suite are the
  contract. Two contracts can disagree, and the suite is the one that a server must pass.
- `docs/protocol.md` also defines the conformance app that each server ships.
