"""`manage.py scribe_reindex <name>`: sends all records of an indexer of `SCRIBE["INDEXERS"]`."""

from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError, CommandParser
from django.utils.module_loading import import_string


class Command(BaseCommand):
    help = "Sends all records of a Scribe indexer to its search engine again."

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("name", help="The name of the indexer in SCRIBE['INDEXERS'].")

    def handle(self, *args: Any, **options: Any) -> None:
        name = options["name"]
        indexers = getattr(settings, "SCRIBE", {}).get("INDEXERS", {})
        if name not in indexers:
            raise CommandError(f"No indexer {name} in SCRIBE['INDEXERS'].")
        indexer = indexers[name]
        indexer = import_string(indexer) if isinstance(indexer, str) else indexer
        job = indexer.reindex()
        try:
            while True:
                self.stdout.write(f"{name}: {next(job):.0%}")
        except StopIteration as done:
            self.stdout.write(f"{name}: {done.value['count']} records")
