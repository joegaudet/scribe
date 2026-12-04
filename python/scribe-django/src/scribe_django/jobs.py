"""Jobs on Django (ADR 0013): a thread of the server process, or a Celery task.

Set `SCRIBE["JOBS"]` to `"scribe_django.jobs.CELERY"` to use Celery. The Celery worker finds
the task `scribe_django.tasks.run_scribe_job` when `scribe_django` is in `INSTALLED_APPS`.
"""

from __future__ import annotations

from django.db import connections

from ._core.jobs import ThreadJobs, execute
from ._core.service import Jobs
from .store import DjangoStore


def run_job(run_id: str) -> None:
    """Runs a queued job to the end. Celery and the thread backend call this."""
    from .conf import config

    execute(DjangoStore(), config().registry, run_id)


def _run_in_thread(run_id: str) -> None:
    try:
        run_job(run_id)
    finally:
        # A thread opens its own database connections. Close them when the job ends.
        connections.close_all()


class CeleryJobs(Jobs):
    """Sends each job to Celery. Celery is not a dependency of scribe-django."""

    def enqueue(self, run_id: str) -> None:
        from .tasks import run_scribe_job

        run_scribe_job.delay(run_id)


THREADS = ThreadJobs(_run_in_thread)
CELERY = CeleryJobs()
