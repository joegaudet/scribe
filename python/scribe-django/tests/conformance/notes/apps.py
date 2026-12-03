from django.apps import AppConfig


class NotesConfig(AppConfig):
    name = "tests.conformance.notes"
    label = "notes"

    def ready(self) -> None:
        from . import commands  # The import registers the commands.

        assert commands
