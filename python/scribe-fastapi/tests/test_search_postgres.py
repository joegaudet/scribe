"""The search route of FastAPI on a real Postgres, through the SQLAlchemy session. conftest.py
collects this file only when SCRIBE_FASTAPI_PG_URL is set. The table is `books_pytest`, so the
conformance app keeps `books`.
"""

import json
import os
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from scribe_fastapi import Scribe, SearchIndex, tsvector_column_sql
from scribe_fastapi._core.protocol import MEDIA_TYPE

FIXTURE = Path(__file__).resolve().parents[3] / "packages/conformance/fixtures/books.json"
DATA = json.loads(FIXTURE.read_text())
SCHEMA = {k: v for k, v in DATA["schema"].items() if k != "name"}


def index(strategy, **extra):
    return SearchIndex(table="books_pytest", strategy=strategy, **SCHEMA, **extra)


INDEXES = {
    "fts": index("fts", tsvector="search"),
    "fts-columns": index("fts"),
    "vector": index("vector"),
    "hybrid": index("hybrid"),
}


def user() -> str:
    return "ada"


@pytest.fixture(scope="module")
def client():
    url = "postgresql+psycopg://" + os.environ["SCRIBE_FASTAPI_PG_URL"].split("://", 1)[1]
    engine = create_engine(url)
    with engine.begin() as connection:
        connection.exec_driver_sql("CREATE EXTENSION IF NOT EXISTS vector")
        connection.exec_driver_sql("CREATE EXTENSION IF NOT EXISTS pg_trgm")
        connection.exec_driver_sql("DROP TABLE IF EXISTS books_pytest")
        connection.exec_driver_sql(
            """CREATE TABLE books_pytest (id text PRIMARY KEY, title text, author text,
               genre text, year integer, pages integer, owner text, embedding vector(64))"""
        )
        connection.exec_driver_sql(
            "INSERT INTO books_pytest VALUES (%s, %s, %s, %s, %s, %s, NULL, %s::vector)",
            [(b["id"], b["title"], b["author"], b["genre"], b["year"], b["pages"],
              str(b["embedding"]).replace(" ", "")) for b in DATA["books"]],
        )
        connection.exec_driver_sql(tsvector_column_sql("books_pytest", SCHEMA["searchable"]))
    app = FastAPI()
    Scribe(session_factory=sessionmaker(engine), get_user=user, search=INDEXES).mount(app)
    with TestClient(app) as client:
        yield client
    with engine.begin() as connection:
        connection.exec_driver_sql("DROP TABLE books_pytest")
    engine.dispose()


def search(client, name, query):
    body = {"data": [{"type": "searches", "attributes": {"index": name, "query": query}}]}
    response = client.post("/scribe/search-results", json=body)
    assert response.headers["content-type"] == MEDIA_TYPE
    return response


def result(client, name, query):
    response = search(client, name, query)
    assert response.status_code == 200, response.text
    [data] = response.json()["data"]
    assert (data["type"], data["id"]) == ("search-results", "0")
    return data["attributes"]


def ids(found):
    return [hit["id"] for hit in found["hits"]]


def test_fts_with_the_stored_tsvector_finds_a_typo_and_hides_the_column(client):
    found = result(client, "fts", {"q": "Frankenstain"})
    assert "7" in ids(found)
    assert "search" not in found["hits"][0]["document"]
    assert "embedding" not in found["hits"][0]["document"]
    assert result(client, "fts-columns", {"q": "Frankenstain", "typo": False})["total"] == 0


def test_each_hit_has_a_string_id_in_its_document_for_the_store(client):
    found = result(client, "fts", {"q": "Frankenstein"})
    assert found["hits"]
    for hit in found["hits"]:
        assert isinstance(hit["id"], str)
        assert hit["document"]["id"] == hit["id"]


def test_hybrid_counts_the_fused_list_on_a_page_after_the_last(client):
    vector = DATA["books"][2]["embedding"]
    query = {"q": "Neuromancer", "semantic": {"vector": vector}}
    first = result(client, "hybrid", query)
    assert ids(first)[0] == "3"
    late = result(client, "hybrid", {**query, "page": 50, "perPage": 5})
    assert (late["hits"], late["total"]) == ([], first["total"])


def test_a_vector_index_refuses_typed_words(client):
    response = search(client, "vector", {"q": "dune"})
    assert response.status_code == 422
    assert response.json()["errors"][0]["code"] == "unsupported"
