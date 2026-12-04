# Command servers of the conformance suite

Each JSON file in this folder is one server. A server track adds its own file and edits no
other file. The suite reads each `*.json` file.

| Field      | Meaning                                                                                                              |
| ---------- | -------------------------------------------------------------------------------------------------------------------- |
| `name`     | The name in the test output.                                                                                         |
| `kind`     | `in-process` (only the fake server) or `http`.                                                                       |
| `url`      | The mount path of the Scribe routes, for example `http://127.0.0.1:4101/scribe`.                                     |
| `start`    | The shell command that starts the server. It runs in `cwd`, relative to the repo root.                               |
| `env`      | Extra environment variables for `start`.                                                                             |
| `timeout`  | Seconds to wait for the first answer of `GET <url>/commands`. The default is 60.                                     |
| `requires` | Environment variables. The server runs only when each one is set, for example `DATABASE_URL`.                        |
| `search`   | `{ "features": [...] }`: the server has `POST /search-results`. The suite runs the search cases with these features. |
| `tokens`   | `true`: the server has `POST /search-tokens`. The suite runs the token cases.                                        |

Without `search` or `tokens`, the suite runs only the command cases. A track adds `search` and
`tokens` when its server has them.

Fixed ports: Node 4100 (Express), 4105 (Fastify), 4106 (Hono), 4108 (Next.js) and 4109 (Postgres);
Rails 4101, Django 4102, FastAPI 4103, Laravel 4104.
