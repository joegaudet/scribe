"""The search route of Django. The checks run before any SQL, so SQLite is enough here."""

from scribe_django._core.search import SearchIndex


def searches(*items):
    return {"data": [{"type": "searches", "attributes": item} for item in items]}


def test_the_search_route_checks_the_index_and_the_query(api, settings):
    books = SearchIndex(table="books", strategy="fts", searchable=["title"],
                        allowed=lambda user: user.pk != "bob")
    settings.SCRIBE = {**settings.SCRIBE, "SEARCH": {"books": books}}
    missing = api.post("/search-results", searches({"index": "nope", "query": {"q": ""}}))
    assert missing.status_code == 404
    assert missing.json()["errors"][0]["source"] == {"pointer": "/data/0/attributes/index"}
    query = {"q": "", "filter": {"field": "colour", "op": "eq", "value": "red"}}
    bad = api.post("/search-results", searches({"index": "books", "query": query}))
    assert (bad.status_code, bad.json()["errors"][0]["code"]) == (422, "invalid-arguments")
    refused = api.post("/search-results", searches({"index": "books", "query": {"q": ""}}),
                       user="bob")
    assert refused.status_code == 403
