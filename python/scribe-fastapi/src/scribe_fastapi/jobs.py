"""Jobs on FastAPI (ADR 0013): a background task of FastAPI, or a Celery task.

The router starts each job after the response. The default backend runs the job there, in a
background task, with a new session. `CeleryJobs` sends the job to a worker instead:

```python
@shared_task(name="myapp.run_scribe_job")
def run_scribe_job(run_id: str) -> None:
    scribe.run_job(run_id)


scribe = Scribe(session_factory=SessionLocal, get_user=current_user,
                jobs=CeleryJobs(run_scribe_job))
```
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from sqlalchemy.orm import Session

from ._core.commands import Registry
from ._core.jobs import execute
from ._core.service import Jobs
from .store import SqlStore


def run_job(session_factory: Callable[[], Session], registry: Registry, run_id: str) -> None:
    """Runs a queued job to the end, with a new session. The backends and a worker call this."""
    with session_factory() as session:
        execute(SqlStore(session), registry, run_id, session=session)


class SessionJobs(Jobs):
    """Runs a job to the end in the background task, with a session of `session_factory`."""

    def __init__(self, session_factory: Callable[[], Session], registry: Registry):
        self.session_factory = session_factory
        self.registry = registry

    def enqueue(self, run_id: str) -> None:
        run_job(self.session_factory, self.registry, run_id)


class CeleryJobs(Jobs):
    """Sends each job to a Celery task: `task.delay(run_id)`. The task calls
    `scribe.run_job(run_id)`. Celery is not a dependency of scribe-fastapi.
    """

    def __init__(self, task: Any):
        self.task = task

    def enqueue(self, run_id: str) -> None:
        self.task.delay(run_id)
