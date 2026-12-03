"""Scribe for Django: the command server, the command log with undo, the search view, scoped
search keys and indexers.

Add `"scribe_django"` to `INSTALLED_APPS`, and mount `scribe_django.urls`. The README has the
details.
"""

from ._core.commands import Command, Registry, RunContext, command, registry
from ._core.log import current_command
from ._core.protocol import ScribeError, Stale
from ._core.search import SearchIndex, tsvector_column_sql
from ._core.service import Jobs
from ._core.tokens import TokenConfig

__version__ = "0.0.0"

__all__ = [
    "Command",
    "Jobs",
    "Registry",
    "RunContext",
    "ScribeError",
    "SearchIndex",
    "Stale",
    "TokenConfig",
    "command",
    "current_command",
    "registry",
    "tsvector_column_sql",
]
