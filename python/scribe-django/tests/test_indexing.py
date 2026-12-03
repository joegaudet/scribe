"""The Django hooks of the indexers: signals, a queryset source and the reindex command."""

from io import StringIO

import pytest
from django.core.management import call_command

from scribe_django._core.indexers import Indexer
from scribe_django.indexing import QuerySetSource, connect
from tests.conformance.notes.models import Note


class MemoryEngine:
    name = "memory"

    def __init__(self):
        self.calls = []

    def upsert(self, docs):
        self.calls.append(("upsert", docs))

    def delete(self, ids):
        self.calls.append(("delete", ids))


def note_doc(note):
    return {"id": str(note.pk), "title": note.title}


@pytest.mark.django_db
def test_signals_send_each_write_after_the_commit(django_capture_on_commit_callbacks):
    engine = MemoryEngine()
    disconnect = connect(Indexer(engine, map=note_doc), Note)
    try:
        with django_capture_on_commit_callbacks(execute=True):
            note = Note.objects.create(id=9, title="Nine", body="", version=1)
            assert engine.calls == []
        with django_capture_on_commit_callbacks(execute=True):
            note.delete()
    finally:
        disconnect()
    assert engine.calls == [("upsert", [{"id": "9", "title": "Nine"}]), ("delete", ["9"])]


@pytest.mark.django_db
def test_the_reindex_command_sends_all_records_in_batches(api, settings):
    engine = MemoryEngine()
    indexer = Indexer(engine, map=note_doc, batch_size=2,
                      source=lambda: QuerySetSource(Note.objects.all()))
    settings.SCRIBE = {**settings.SCRIBE, "INDEXERS": {"notes": indexer}}
    out = StringIO()
    call_command("scribe_reindex", "notes", stdout=out)
    assert [len(docs) for _, docs in engine.calls] == [2, 1]
    assert out.getvalue().splitlines()[-1] == "notes: 3 records"
