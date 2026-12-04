"""The Celery task of Scribe jobs. Only `CeleryJobs` and the Celery worker import this module."""

from celery import shared_task

from .jobs import run_job


@shared_task(name="scribe_django.tasks.run_scribe_job")
def run_scribe_job(run_id: str) -> None:
    run_job(run_id)
