"""Jobs on FastAPI (ADR 0013). The router starts each job as a background task of FastAPI,
after the response. The default backend runs the job there, with a new session.
"""

from __future__ import annotations

from collections.abc import Callable

from sqlalchemy.orm import Session

from ._core.commands import Registry
from ._core.jobs import execute
from ._core.service import Jobs
from .store import SqlStore


class SessionJobs(Jobs):
    """Runs a job to the end in the background task, with a session of `session_factory`."""

    def __init__(self, session_factory: Callable[[], Session], registry: Registry):
        self.session_factory = session_factory
        self.registry = registry

    def enqueue(self, run_id: str) -> None:
        with self.session_factory() as session:
            execute(SqlStore(session), self.registry, run_id, session=session)
