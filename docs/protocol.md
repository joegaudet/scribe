# The command protocol

This document is the contract of ADR 0009 and ADR 0010. `@scribe-ts/protocol` has the same
types, and `@scribe-ts/conformance` checks each server against this document over HTTP.

All bodies are JSON:API documents with the media type `application/vnd.api+json`. All routes
are below a mount path that the host chooses, for example `/scribe`.

## Routes

| Method | Route                    | Answer                                          |
| ------ | ------------------------ | ----------------------------------------------- |
| GET    | `/commands`              | 200, the commands that the user may run         |
| GET    | `/commands/{id}/options` | 200, one page of options for one step           |
| POST   | `/command-runs`          | 201 (done or failed) or 202 (queued or running) |
| GET    | `/command-runs/{id}`     | 200, the run                                    |
| GET    | `/history-entries`       | 200, one page of history, newest first          |
| POST   | `/undos`                 | 201, the history entry after the undo           |
| POST   | `/redos`                 | 201, the history entry after the redo           |
| POST   | `/search-tokens`         | 201, a scoped search key (ADR 0002)             |

### Query parameters

- `GET /commands`: `filter[context]` is a comma-separated list of the context keys that the
  client has, for example `filter[context]=note`. The server lists a command only when the
  client has each key in its `needs`. With no filter, the server lists all allowed commands.
- `GET /commands/{id}/options`: `filter[step]` (required), `filter[q]` (the typed text),
  `page[size]` (default 20, max 100), `page[cursor]`. The answer has `links.next`, or null on
  the last page.
- `GET /history-entries`: `filter[scope]` (required), `page[size]`, `page[cursor]`.

### Run

The request body:

```json
{
  "data": {
    "type": "command-runs",
    "attributes": {
      "command": "note.rename",
      "arguments": { "title": "New title" },
      "context": { "note": "1" }
    }
  }
}
```

The server checks, in this order:

1. The command exists. Else 404 `not-found`.
2. The policy hook allows the user. Else 403 `forbidden`.
3. Each key in `needs` is in `context`. Else 422 `invalid-arguments` with
   `source.pointer` `/data/attributes/context`.
4. The arguments match the JSON Schema. Else 422 `invalid-arguments`, one error for each
   problem, with `source.pointer` `/data/attributes/arguments/<field>`.
5. The headers (below) are well formed. Else 400 `bad-header`.

### Undo and redo

The body is `{ "data": { "type": "undos", "attributes": { "entry": "<history entry id>" } } }`.
An undo reverts all commands of the group of the entry, newest change first. It is refused
with 409 `stale` when a record is not at its logged `versionAfter`, and with 409
`not-writable` when the entry is already undone (or, for a redo, not undone).

## Headers

| Header                | Where    | Rule                                                                |
| --------------------- | -------- | ------------------------------------------------------------------- |
| `X-Command`           | request  | `<id>` or `<id>; scope=<kind>:<number>`. Malformed: 400.            |
| `X-Command-Group`     | request  | A UUID. Commands with the same group are one history entry.         |
| `X-Command-Client-Id` | request  | A UUID. A retry with the same id and user answers the first result. |
| `If-Match`            | request  | `2`, `"2"`, `W/"2"`, or `*`. A newer record: 409 `stale`.           |
| `X-Command-Seq`       | response | The sequence number of the log row of a logged write.               |

The run route reads the same headers. The command id comes from the body there, so `X-Command`
gives only the scope.

A 409 `stale` error has `meta`: `{ "actor": { "id": "…" } | null, "seq": n | null,
"version": n | null }`.

## The conformance app

Each server ships a small app for the conformance suite. It has the commands below, on one
model, `note` (`id`, `title`, `body`, `version`), in a store that starts with these rows:

| id  | title   | body    | version |
| --- | ------- | ------- | ------- |
| `1` | `Alpha` | `one`   | 1       |
| `2` | `Beta`  | `two`   | 1       |
| `3` | `Gamma` | `three` | 1       |

The app has two users. A request with the header `X-Test-User: ada` is Ada. A request with
`X-Test-User: bob` is Bob. A request without the header is Ada. Bob may not run
`admin.purge`. Ada may run all commands.

`POST /test/reset` puts the store and the log back to the start rows. Only the conformance app
has this route.

| Command       | Needs  | Arguments (JSON Schema)                  | Steps                                 | Undoable | Behavior                                                                                                                                                                                                            |
| ------------- | ------ | ---------------------------------------- | ------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nav.home`    |        | `{}`                                     |                                       | no       | Result `{ "href": "/" }`.                                                                                                                                                                                           |
| `note.create` |        | `title`: string, 1 to 80 chars, required |                                       | yes      | Makes a note with the next free id. Result `{ "id": "<id>" }`.                                                                                                                                                      |
| `note.rename` | `note` | `title`: string, 1 to 80 chars, required |                                       | yes      | Sets the title of the context note. Checks `If-Match` against `version`.                                                                                                                                            |
| `note.delete` | `note` | `{}`                                     |                                       | yes      | Deletes the context note.                                                                                                                                                                                           |
| `note.open`   |        | `note`: string, required                 | `note`, source `server`, preview true | no       | Result `{ "href": "/notes/<id>" }`. Options: the notes whose title has `q`, case-insensitive, ordered by id. Option `label` is the title, `value` is the id, `kind` is `Note`, `preview` is `{ "body": "<body>" }`. |
| `note.export` |        | `{}`                                     |                                       | no       | A job. The first GET answers `running` with progress 0.5. The second GET answers `done` with result `{ "count": <number of notes> }`.                                                                               |
| `admin.purge` |        | `{}`                                     |                                       | yes      | Only Ada. Deletes all notes.                                                                                                                                                                                        |

The scope of each `note.*` write is `notes:1` (one scope for the whole app). The history route
answers for `filter[scope]=notes:1`.
