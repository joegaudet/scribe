import types

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from scribe_fastapi import Scribe
from scribe_fastapi._core.commands import Registry
from scribe_fastapi._core.log import Run
from scribe_fastapi.jobs import CeleryJobs, SessionJobs
from scribe_fastapi.store import SqlStore
from tests.conformance.app import make_app, user


@pytest.fixture
def sessions() -> sessionmaker:
    _, scribe = make_app("sqlite://")
    return scribe.session_factory


@pytest.fixture
def jobs_registry():
    registry = Registry()

    @registry.command("count", "Count")
    def count(ctx):
        yield 0.5
        return {"count": ctx.args["n"], "session": ctx.session is not None}

    @registry.command("broken", "Broken")
    def broken(ctx):
        yield 0.1
        raise RuntimeError("boom")

    return registry


def queued(sessions, command, **args):
    with sessions.begin() as session:
        SqlStore(session).save_run(
            Run(id=command, command=command, arguments=args, context={}, actor="ada",
                status="queued")
        )
    return command


def find(sessions, run_id):
    with sessions() as session:
        return SqlStore(session).find_run(run_id)


def test_session_jobs_run_a_job_to_the_end(sessions, jobs_registry):
    SessionJobs(sessions, jobs_registry).enqueue(queued(sessions, "count", n=2))
    run = find(sessions, "count")
    assert (run.status, run.result) == ("done", {"count": 2, "session": True})


def test_a_job_that_raises_fails(sessions, jobs_registry):
    SessionJobs(sessions, jobs_registry).enqueue(queued(sessions, "broken"))
    run = find(sessions, "broken")
    assert run.status == "failed"
    assert run.error["code"] == "command-failed"


def test_celery_jobs_send_the_run_to_the_task():
    sent = []
    CeleryJobs(types.SimpleNamespace(delay=sent.append)).enqueue("r1")
    assert sent == ["r1"]


def test_a_worker_runs_a_job_with_run_job(sessions, jobs_registry):
    scribe = Scribe(session_factory=sessions, get_user=user, registry=jobs_registry)
    scribe.run_job(queued(sessions, "count", n=5))
    assert find(sessions, "count").result == {"count": 5, "session": True}


def test_the_default_backend_runs_the_job_after_the_response(sessions):
    scribe = Scribe(session_factory=sessions, get_user=user)
    app = FastAPI()
    scribe.mount(app)
    body = {"data": {"type": "command-runs", "attributes": {"command": "note.export"}}}
    with TestClient(app) as client:
        start = client.post("/scribe/command-runs", json=body)
        assert start.status_code == 202
        assert start.json()["data"]["attributes"]["status"] == "queued"
        poll = client.get(f"/scribe/command-runs/{start.json()['data']['id']}").json()
    attributes = poll["data"]["attributes"]
    assert (attributes["status"], attributes["result"]) == ("done", {"count": 0})
