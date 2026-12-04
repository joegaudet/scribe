"""Starts the conformance app on port 4102: `uv run python -m tests.conformance.serve`."""

import os

import django
from django.core.management import call_command

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "tests.conformance.settings")
django.setup()
call_command("migrate", run_syncdb=True, verbosity=0)
call_command("runserver", os.environ.get("PORT", "127.0.0.1:4102"), use_reloader=False)
