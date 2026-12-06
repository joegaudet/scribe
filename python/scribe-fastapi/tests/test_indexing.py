"""The SQLAlchemy hooks of the indexers, the select source and the reindex function."""

import subprocess
import sys

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from scribe_fastapi import Indexer, Scribe
from scribe_fastapi._core.commands import Registry
from scribe_fastapi._core.jobs import start, step
from scribe_fastapi._core.log import Run
from scribe_fastapi.cli import main
from scribe_fastapi.indexing import SelectSource, reindex, watch
from scribe_fastapi.models import metadata
from scribe_fastapi.store import SqlStore
from tests.conformance.app import Base, Note, user


class MemoryEngine:
    name = "memory"

    def __init__(self):
        self.calls = []

    def upsert(self, docs):
        self.calls.append(("upsert", docs))

    def delete(self, ids):
        self.calls.append(("delete", ids))


def sessions():
    engine = create_engine("sqlite://", poolclass=StaticPool,
                           connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    metadata.create_all(engine)
    return sessionmaker(engine)


def note_doc(note):
    return {"id": str(note.id), "title": note.title}


def three_notes():
    factory = sessions()
    with factory.begin() as session:
        session.add_all([Note(id=i, title=str(i)) for i in (1, 2, 3)])
    return factory


def notes_indexer(factory, engine):
    return Indexer(engine, map=note_doc, batch_size=2,
                   source=lambda: SelectSource(factory, select(Note).order_by(Note.id)))


def test_watch_sends_the_writes_of_a_commit_and_not_of_a_rollback():
    factory = sessions()
    engine = MemoryEngine()
    watch(Indexer(engine, map=note_doc), Note, factory)
    with factory() as session:
        session.add(Note(id=1, title="One"))
        session.flush()
        session.rollback()
        session.add(Note(id=2, title="Two"))
        session.commit()
        assert engine.calls == [("upsert", [{"id": "2", "title": "Two"}])]
        note = session.get(Note, 2)
        note.title = "Deux"
        session.commit()
        session.delete(session.get(Note, 2))
        session.commit()
    assert engine.calls[1:] == [("upsert", [{"id": "2", "title": "Deux"}]), ("delete", ["2"])]


def test_reindex_sends_all_rows_of_a_select_in_batches():
    factory = sessions()
    with factory.begin() as session:
        session.add_all([Note(id=i, title=str(i)) for i in (1, 2, 3)])
    engine = MemoryEngine()
    indexer = Indexer(engine, map=note_doc, batch_size=2)
    result = reindex(indexer, SelectSource(factory, select(Note).order_by(Note.id)))
    assert result == {"count": 3}
    assert [[d["id"] for d in docs] for _, docs in engine.calls] == [["1", "2"], ["3"]]


def test_watch_gives_a_function_that_stops_it():
    factory = sessions()
    engine = MemoryEngine()
    stop = watch(Indexer(engine, map=note_doc), Note, factory)
    stop()
    with factory.begin() as session:
        session.add(Note(id=1, title="One"))
    assert engine.calls == []


def test_the_reindex_command_sends_all_records_in_batches(monkeypatch, capsys):
    engine = MemoryEngine()
    indexer = notes_indexer(three_notes(), engine)
    scribe = Scribe(session_factory=sessions(), get_user=user, indexers={"notes": indexer})
    monkeypatch.setattr(sys.modules[__name__], "SCRIBE", scribe, raising=False)
    main(["reindex", f"{__name__}:SCRIBE", "notes"])
    assert [len(docs) for _, docs in engine.calls] == [2, 1]
    assert capsys.readouterr().out.splitlines() == ["notes: 67%", "notes: 100%", "notes: 3 records"]
    with pytest.raises(SystemExit, match="No indexer nope"):
        main(["reindex", f"{__name__}:SCRIBE", "nope"])


def test_python_m_scribe_fastapi_runs_the_command_line():
    done = subprocess.run([sys.executable, "-m", "scribe_fastapi", "reindex", "--help"],
                          capture_output=True, text=True, check=True)
    assert "module:attribute" in done.stdout


def test_a_reindex_is_the_job_of_a_command():
    engine = MemoryEngine()
    factory = three_notes()
    indexer = notes_indexer(factory, engine)
    registry = Registry()

    @registry.command("notes.reindex", "Reindex the notes")
    def reindex_notes(ctx):
        return (yield from indexer.reindex())

    with factory() as session:
        store = SqlStore(session)
        run = Run(id="r1", command="notes.reindex", arguments={}, context={}, actor="ada",
                  status="queued")
        with store.atomic():
            store.save_run(run)
        assert registry.get("notes.reindex").is_job
        job = start(store, registry, run, session=session)
        progress = []
        while step(store, run, job):
            progress.append(run.progress)
    assert progress == [2 / 3, 1.0]
    assert (run.status, run.result) == ("done", {"count": 3})
