"""The search route of FastAPI. The checks run before any SQL, so SQLite is enough here."""

import pytest
from fastapi.testclient import TestClient

from scribe_fastapi import SearchIndex
from tests.conftest import Api
from tests.conformance.app import make_app


def searches(*items):
    return {"data": [{"type": "searches", "attributes": item} for item in items]}


@pytest.fixture
def search_api():
    books = SearchIndex(table="books", strategy="fts", searchable=["title"],
                        allowed=lambda user: user != "bob")
    app, _ = make_app("sqlite://", search={"books": books})
    with TestClient(app) as client:
        yield Api(client)


def test_the_search_route_checks_the_index_and_the_query(search_api):
    missing = search_api.post("/search-results", searches({"index": "nope", "query": {"q": ""}}))
    assert missing.status_code == 404
    assert missing.json()["errors"][0]["source"] == {"pointer": "/data/0/attributes/index"}
    query = {"q": "", "filter": {"field": "colour", "op": "eq", "value": "red"}}
    bad = search_api.post("/search-results", searches({"index": "books", "query": query}))
    assert (bad.status_code, bad.json()["errors"][0]["code"]) == (422, "invalid-arguments")
    refused = search_api.post("/search-results",
                              searches({"index": "books", "query": {"q": ""}}), user="bob")
    assert refused.status_code == 403
