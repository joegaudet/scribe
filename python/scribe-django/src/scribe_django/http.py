"""JSON:API responses."""

from __future__ import annotations

import json
from typing import Any

from django.core.serializers.json import DjangoJSONEncoder
from django.http import HttpRequest, HttpResponse

from ._core.protocol import HEADER_SEQ, MEDIA_TYPE, ScribeError


def respond(status: int, body: Any, seq: int | None = None) -> HttpResponse:
    response = HttpResponse(
        json.dumps(body, cls=DjangoJSONEncoder), status=status, content_type=MEDIA_TYPE
    )
    if seq is not None:
        response[HEADER_SEQ] = str(seq)
    return response


def error_response(caught: ScribeError) -> HttpResponse:
    return respond(caught.status, {"errors": caught.errors})


def body(request: HttpRequest) -> Any:
    try:
        return json.loads(request.body or b"null")
    except ValueError:
        return None
