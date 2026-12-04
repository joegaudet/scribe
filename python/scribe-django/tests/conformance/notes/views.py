from django.db import connection
from django.http import HttpRequest, HttpResponse
from django.views.decorators.http import require_POST

from scribe_django.models import CommandChange, CommandLog, CommandRun

from .commands import JOBS
from .models import Note

START = [(1, "Alpha", "one"), (2, "Beta", "two"), (3, "Gamma", "three")]


@require_POST
def reset(request: HttpRequest) -> HttpResponse:
    """Puts the store and the log back to the start rows. Only the conformance app has it."""
    CommandChange.objects.all().delete()
    CommandLog.objects.all().delete()
    CommandRun.objects.all().delete()
    Note.objects.all().delete()
    Note.objects.bulk_create([Note(id=i, title=t, body=b, version=1) for i, t, b in START])
    JOBS.jobs.clear()
    if connection.vendor == "postgresql":
        from .search import load_books

        load_books()
    return HttpResponse(status=204)
