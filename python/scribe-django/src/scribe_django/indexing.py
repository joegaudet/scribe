"""The Django hooks of the indexers (ADR 0072). Indexers use model signals; the log does not.

```python
from scribe_django import Indexer, TypesenseEngine
from scribe_django.indexing import QuerySetSource, connect

books = Indexer(
    TypesenseEngine(url=..., api_key=..., collection="books"),
    map=lambda book: {"id": str(book.pk), "title": book.title},
    source=lambda: QuerySetSource(Book.objects.all()),
)
connect(books, Book)  # for example in AppConfig.ready()
```

`SCRIBE["INDEXERS"] = {"books": books}` names it for `manage.py scribe_reindex books`.
"""

from __future__ import annotations

from collections.abc import Callable, Iterator
from typing import Any

from django.db import models, transaction
from django.db.models.signals import post_delete, post_save

from ._core.indexers import Indexer


class QuerySetSource:
    """The records of a queryset for a reindex, in pages ordered by the primary key."""

    def __init__(self, queryset: models.QuerySet[Any]):
        self.queryset = queryset.order_by("pk")

    def count(self) -> int:
        return self.queryset.count()

    def batches(self, size: int) -> Iterator[list[Any]]:
        start = 0
        while batch := list(self.queryset[start : start + size]):
            yield batch
            start += size


def connect(indexer: Indexer, model: type[models.Model]) -> Callable[[], None]:
    """Sends each save and each delete of `model` to the engine after the commit. A write that
    rolls back sends nothing. It gives a function that disconnects the signals.
    """

    def saved(sender: Any, instance: Any, **kwargs: Any) -> None:
        transaction.on_commit(lambda: indexer.upsert([instance]))

    def deleted(sender: Any, instance: Any, **kwargs: Any) -> None:
        pk = str(instance.pk)
        transaction.on_commit(lambda: indexer.delete([pk]))

    post_save.connect(saved, sender=model, weak=False)
    post_delete.connect(deleted, sender=model, weak=False)

    def disconnect() -> None:
        post_save.disconnect(saved, sender=model)
        post_delete.disconnect(deleted, sender=model)

    return disconnect
