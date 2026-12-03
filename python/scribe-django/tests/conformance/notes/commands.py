"""The commands of the conformance app (docs/protocol.md), on the model `Note`."""

from __future__ import annotations

from collections.abc import Generator
from typing import Any

from django.db.models import Max

from scribe_django import RunContext, TokenConfig, command
from scribe_django._core.jobs import start, step
from scribe_django._core.service import Jobs
from scribe_django.store import DjangoStore
from scribe_django.writes import check_version, record, snapshot

from .models import Note

TITLE = {"type": "string", "minLength": 1, "maxLength": 80}
SCOPE = "notes:1"

TOKENS = TokenConfig(
    keys={
        "typesense": "conformance-typesense-key",
        "meilisearch": {
            "key": "conformance-meili-key",
            "uid": "00000000-0000-4000-8000-000000000001",
        },
        "algolia": "conformance-algolia-key",
    },
    indexes=["books"],
    filter=lambda user: {"field": "owner", "op": "eq", "value": user.pk},
    allowed=lambda user, provider, index: not (user.pk == "bob" and provider == "algolia"),
)


class StepJobs(Jobs):
    """Runs one step of a job on each GET of the run, so the suite sees each status in order."""

    def __init__(self) -> None:
        self.jobs: dict[str, Any] = {}

    def enqueue(self, run_id: str) -> None:
        return None

    def poll(self, run_id: str) -> None:
        from scribe_django.conf import config

        store = DjangoStore()
        run = store.find_run(run_id)
        if run is None or run.status in ("done", "failed"):
            return
        if run.status == "queued":
            self.jobs[run_id] = start(store, config().registry, run)
        step(store, run, self.jobs[run_id])


JOBS = StepJobs()


def _note(ctx: RunContext) -> Note:
    return Note.objects.get(pk=ctx.context["note"])


@command("nav.home", "Go to the home page", section="go-to")
def nav_home(ctx: RunContext) -> dict[str, str]:
    return {"href": "/"}


@command(
    "note.create",
    "Create a note",
    arguments={"type": "object", "properties": {"title": TITLE}, "required": ["title"]},
    undoable=True,
    scope=SCOPE,
)
def note_create(ctx: RunContext) -> dict[str, str]:
    top = Note.objects.aggregate(top=Max("id"))["top"] or 0
    note = Note.objects.create(id=top + 1, title=ctx.args["title"], body="")
    record(note, None, snapshot(note))
    return {"id": str(note.id)}


@command(
    "note.rename",
    "Rename the note",
    needs=["note"],
    arguments={"type": "object", "properties": {"title": TITLE}, "required": ["title"]},
    undoable=True,
    scope=SCOPE,
)
def note_rename(ctx: RunContext) -> None:
    note = _note(ctx)
    check_version(note)
    before = snapshot(note)
    note.title = ctx.args["title"]
    note.version += 1
    note.save()
    record(note, before, snapshot(note))


@command("note.delete", "Delete the note", needs=["note"], undoable=True, scope=SCOPE)
def note_delete(ctx: RunContext) -> None:
    note = _note(ctx)
    check_version(note)
    before = snapshot(note)
    note.delete()
    record(note, before, None)


def _open_options(ctx: RunContext, step: str, q: str) -> list[dict[str, Any]]:
    notes = Note.objects.filter(title__icontains=q).order_by("id")
    return [
        {"label": n.title, "value": str(n.id), "kind": "Note", "preview": {"body": n.body}}
        for n in notes
    ]


@command(
    "note.open",
    "Open a note",
    arguments={"type": "object", "properties": {"note": {"type": "string"}}, "required": ["note"]},
    steps=[{"name": "note", "title": "Choose a note", "source": "server", "preview": True}],
    options=_open_options,
)
def note_open(ctx: RunContext) -> dict[str, str]:
    return {"href": f"/notes/{ctx.args['note']}"}


@command("note.export", "Export the notes")
def note_export(ctx: RunContext) -> Generator[float, None, dict[str, int]]:
    yield 0.5
    return {"count": Note.objects.count()}


@command(
    "admin.purge",
    "Delete all notes",
    undoable=True,
    scope=SCOPE,
    allowed=lambda user, context: user.pk == "ada",
)
def admin_purge(ctx: RunContext) -> None:
    for note in Note.objects.order_by("id"):
        before = snapshot(note)
        note.delete()
        record(note, before, None)
