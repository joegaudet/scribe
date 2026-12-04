"""Jobs (ADR 0013): a long command runs after the response, and the client polls the run."""

from __future__ import annotations

import threading
from collections.abc import Callable, Generator
from typing import Any

from .commands import Registry, RunContext
from .log import Run, Store
from .protocol import error
from .service import Jobs

Job = Generator[float, None, Any]


def start(store: Store, registry: Registry, run: Run, user: Any = None, session: Any = None) -> Job:
    """Starts the job of a run: the generator of its command. The run is `running` now."""
    command = registry.get(run.command)
    ctx = RunContext(
        args=run.arguments, context=run.context, user=user, actor=run.actor, session=session
    )
    run.status, run.progress = "running", 0.0
    with store.atomic():
        store.save_run(run)
    job: Job = command.run(ctx)
    return job


def step(store: Store, run: Run, job: Job) -> bool:
    """Runs the job to its next progress value. Gives False when the job is done or failed."""
    more = True
    try:
        run.progress = float(next(job))
    except StopIteration as stop:
        run.status, run.progress, run.result, more = "done", 1.0, stop.value, False
    except Exception as caught:
        run.status, more = "failed", False
        run.error = error(500, "command-failed", "The command failed", detail=str(caught))
    with store.atomic():
        store.save_run(run)
    return more


def execute(store: Store, registry: Registry, run_id: str, session: Any = None) -> None:
    """Runs a job to the end. A worker (a thread, Celery, a background task) calls this."""
    run = store.find_run(run_id)
    if run is None or run.status != "queued":
        return
    job = start(store, registry, run, session=session)
    while step(store, run, job):
        pass


class ThreadJobs(Jobs):
    """Runs each job in a thread of the server process. `work(run_id)` runs the job."""

    def __init__(self, work: Callable[[str], None]):
        self.work = work

    def enqueue(self, run_id: str) -> None:
        threading.Thread(target=self.work, args=(run_id,), daemon=True).start()
