import os

import pytest
from fastapi.testclient import TestClient

from tests.conformance.app import make_app

MEDIA = "application/vnd.api+json"


class Api:
    """A JSON:API client on the FastAPI test client."""

    def __init__(self, client):
        self.client = client

    def get(self, path, user="ada"):
        return self.client.get(f"/scribe{path}", headers={"X-Test-User": user})

    def post(self, path, body=None, user="ada", **headers):
        return self.client.post(
            f"/scribe{path}",
            json=body,
            headers={"X-Test-User": user, "Content-Type": MEDIA, **headers},
        )

    def run(self, command, args=None, context=None, user="ada", **headers):
        attributes = {"command": command, "arguments": args or {}}
        if context is not None:
            attributes["context"] = context
        body = {"data": {"type": "command-runs", "attributes": attributes}}
        return self.post("/command-runs", body, user=user, **headers)

    def history(self):
        return self.get("/history-entries?filter[scope]=notes:1").json()["data"]

    def titles(self):
        response = self.get("/commands/note.open/options?filter[step]=note&page[size]=100")
        return [item["attributes"]["label"] for item in response.json()["data"]]

    def undo(self, entry, redo=False, user="ada"):
        kind = "redos" if redo else "undos"
        body = {"data": {"type": kind, "attributes": {"entry": entry}}}
        return self.post(f"/{kind}", body, user=user)


@pytest.fixture
def api():
    app, _ = make_app("sqlite://")
    with TestClient(app) as client:
        api = Api(client)
        assert api.post("/test/reset").status_code == 204
        yield api


# The tests that need Postgres are collected only when SCRIBE_FASTAPI_PG_URL is set, so the
# default run stays fast and has no skipped tests.
if not os.environ.get("SCRIBE_FASTAPI_PG_URL"):
    collect_ignore_glob = ["test_search_postgres.py"]
