"""The Django project of the conformance app (docs/protocol.md). Tests only: not in the wheel."""

import tempfile
from pathlib import Path

SECRET_KEY = "conformance-only"
DEBUG = False
ALLOWED_HOSTS = ["127.0.0.1", "localhost", "testserver"]
INSTALLED_APPS = ["scribe_django", "tests.conformance.notes"]
MIDDLEWARE = ["tests.conformance.notes.users.TestUserMiddleware"]
ROOT_URLCONF = "tests.conformance.urls"
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": str(Path(tempfile.gettempdir()) / "scribe-django-conformance.sqlite3"),
    }
}
USE_TZ = True
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
SCRIBE = {
    "ACTOR": "tests.conformance.notes.users.actor",
    "TOKENS": "tests.conformance.notes.commands.TOKENS",
    "JOBS": "tests.conformance.notes.commands.JOBS",
}
