"""Host views with the write wrapper, for tests/test_writes.py."""

import json

from django.http import HttpResponse, JsonResponse
from django.urls import include, path
from rest_framework.authentication import BaseAuthentication
from rest_framework.response import Response
from rest_framework.views import APIView

from scribe_django.writes import CommandWriteMixin, check_version, logged_write, record, snapshot
from tests.conformance.notes.models import Note
from tests.conformance.notes.users import TestUser


def _rename(request, id):
    note = Note.objects.get(pk=id)
    check_version(note)
    before = snapshot(note)
    note.title = json.loads(request.body)["title"]
    note.version += 1
    note.save()
    record(note, before, snapshot(note))
    return note


@logged_write
def rename(request, id):
    note = _rename(request, id)
    if note.title == "bad":
        return JsonResponse({"errors": []}, status=422)
    return JsonResponse({"title": note.title})


class HeaderAuthentication(BaseAuthentication):
    """DRF authentication from a header, so the mixin must take the user from DRF."""

    def authenticate(self, request):
        return TestUser(request.headers.get("X-Drf-User", "carol")), None


class RenameView(CommandWriteMixin, APIView):
    authentication_classes = [HeaderAuthentication]
    permission_classes = []

    def patch(self, request, id):
        return Response({"title": _rename(request, id).title})


def plain(request):
    return HttpResponse("ok")


urlpatterns = [
    path("notes/<int:id>", rename),
    path("drf/notes/<int:id>", RenameView.as_view()),
    path("plain", logged_write(plain)),
    path("", include("tests.conformance.urls")),
]
