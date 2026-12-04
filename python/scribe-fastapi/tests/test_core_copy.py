"""The `_core` folder of scribe-fastapi is a copy of the one of scribe-django (ADR 0070)."""

from pathlib import Path

HERE = Path(__file__).resolve().parents[1] / "src/scribe_fastapi/_core"
DJANGO = Path(__file__).resolve().parents[2] / "scribe-django/src/scribe_django/_core"


def test_the_core_is_the_same_as_the_django_core():
    mine = {p.name: p.read_text() for p in HERE.glob("*.py")}
    theirs = {p.name: p.read_text() for p in DJANGO.glob("*.py")}
    assert mine == theirs
