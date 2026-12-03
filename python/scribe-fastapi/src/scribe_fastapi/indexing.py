"""The SQLAlchemy hooks of the indexers (ADR 0072). Indexers use ORM events; the log does not.

```python
from scribe_fastapi import Indexer, TypesenseEngine
from scribe_fastapi.indexing import SelectSource, reindex, watch

books = Indexer(TypesenseEngine(url=..., api_key=..., collection="books"),
                map=lambda book: {"id": str(book.id), "title": book.title})
watch(books, Book, SessionLocal)
reindex(books, SelectSource(SessionLocal, select(Book).order_by(Book.id)))
```

`indexer.reindex(source)` is also the job of a command: `return (yield from …)` (ADR 0013).
"""

from __future__ import annotations

from collections.abc import Callable, Iterator
from typing import Any

from sqlalchemy import Select, event, func, inspect, select
from sqlalchemy.orm import Session

from ._core.indexers import Indexer, reindex

__all__ = ["SelectSource", "reindex", "watch"]


class SelectSource:
    """The rows of a select for a reindex. Give the select an `order_by`, so pages are stable."""

    def __init__(self, session_factory: Callable[[], Session], statement: Select[Any]):
        self.session_factory = session_factory
        self.statement = statement

    def count(self) -> int:
        with self.session_factory() as session:
            counted = select(func.count()).select_from(self.statement.order_by(None).subquery())
            return int(session.scalar(counted) or 0)

    def batches(self, size: int) -> Iterator[list[Any]]:
        start = 0
        with self.session_factory() as session:
            while rows := list(session.scalars(self.statement.limit(size).offset(start))):
                yield rows
                start += size


def watch(indexer: Indexer, model: type[Any], session_factory: Any) -> None:
    """Sends the inserts, updates and deletes of `model` to the engine after each commit of a
    session of `session_factory` (a `sessionmaker`). A rollback sends nothing. The documents
    are made at the flush, because a commit can expire the attributes of a row.
    """
    key = ("scribe-index", id(indexer))

    def pending(session: Session) -> dict[str, Any]:
        return session.info.setdefault(key, {"upsert": {}, "delete": set()})

    def after_flush(session: Session, context: Any) -> None:
        state = pending(session)
        for row in [*session.new, *session.dirty]:
            if isinstance(row, model):
                doc = indexer.map(row)
                state["upsert"][doc["id"]] = doc
                state["delete"].discard(doc["id"])
        for row in session.deleted:
            if isinstance(row, model):
                id = str(inspect(row).identity[0])
                state["upsert"].pop(id, None)
                state["delete"].add(id)

    def after_commit(session: Session) -> None:
        state = session.info.pop(key, None)
        if state and state["upsert"]:
            indexer.send(list(state["upsert"].values()))
        if state and state["delete"]:
            indexer.delete(sorted(state["delete"]))

    def after_rollback(session: Session) -> None:
        session.info.pop(key, None)

    event.listen(session_factory, "after_flush", after_flush)
    event.listen(session_factory, "after_commit", after_commit)
    event.listen(session_factory, "after_rollback", after_rollback)
