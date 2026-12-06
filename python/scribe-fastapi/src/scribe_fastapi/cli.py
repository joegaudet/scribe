"""The command line of scribe-fastapi. It does the work of `manage.py scribe_reindex` on Django.

```bash
python -m scribe_fastapi reindex myapp.main:scribe books
```

`myapp.main:scribe` is the `Scribe` object, as `module:attribute` (the form of uvicorn).
`books` is the name of an indexer in `Scribe(indexers=...)`.
"""

from __future__ import annotations

import argparse
import sys
from collections.abc import Sequence
from typing import TextIO

from .router import Scribe
from .store import _class


def reindex(scribe: Scribe, name: str, out: TextIO) -> None:
    """Sends all records of an indexer of `scribe` again, and writes its progress to `out`."""
    indexer = scribe.indexers.get(name)
    if indexer is None:
        raise SystemExit(f"No indexer {name} in the indexers of the Scribe.")
    job = indexer.reindex()
    try:
        while True:
            print(f"{name}: {next(job):.0%}", file=out)
    except StopIteration as done:
        print(f"{name}: {done.value['count']} records", file=out)


def main(argv: Sequence[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="python -m scribe_fastapi")
    commands = parser.add_subparsers(dest="command", required=True)
    command = commands.add_parser(
        "reindex", help="Send all records of a Scribe indexer to its search engine again."
    )
    command.add_argument(
        "scribe", help="The Scribe object, as module:attribute, for example myapp.main:scribe."
    )
    command.add_argument("name", help="The name of the indexer in Scribe(indexers=...).")
    options = parser.parse_args(argv)
    if ":" not in options.scribe:
        parser.error(f"Give the Scribe object as module:attribute, not {options.scribe}.")
    scribe = _class(options.scribe)
    if not isinstance(scribe, Scribe):
        parser.error(f"{options.scribe} is not a Scribe object.")
    reindex(scribe, options.name, sys.stdout)
