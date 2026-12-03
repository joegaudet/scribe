"""The `@command` decorator (ADR 0011) and the registry of commands."""

from __future__ import annotations

import inspect
from collections.abc import Callable, Iterator, Sequence
from dataclasses import dataclass, field
from typing import Any

from .protocol import not_found

Allowed = Callable[[Any, dict[str, str]], bool]


@dataclass
class RunContext:
    """What a command gets when it runs.

    `user` is the host user (None in a job that runs in another process). `actor` is the id
    of the user in the log. `session` is the database session of the stack, if it has one.
    """

    args: dict[str, Any]
    context: dict[str, str]
    user: Any
    actor: str
    if_match: int | None = None
    session: Any = None


@dataclass
class Command:
    """One command of the catalog.

    `run(ctx)` gives the result. A generator function is a job (ADR 0013): it yields the
    progress (0 to 1) and returns the result. `options(ctx, step, q)` gives the options of a
    step as a list (or a sliceable query) of `{label, value, kind?, preview?}`. `scope` is a
    string or `scope(ctx)`, for writes without a scope in `X-Command`.
    """

    id: str
    title: str
    run: Callable[[RunContext], Any]
    needs: Sequence[str] = ()
    arguments: dict[str, Any] = field(default_factory=lambda: {"type": "object", "properties": {}})
    steps: list[dict[str, Any]] | None = None
    undoable: bool = False
    section: str | None = None
    aliases: list[str] | None = None
    keys: list[str] | None = None
    allowed: Allowed | None = None
    options: Callable[[RunContext, str, str], Sequence[dict[str, Any]]] | None = None
    scope: str | Callable[[RunContext], str | None] | None = None

    @property
    def is_job(self) -> bool:
        return inspect.isgeneratorfunction(self.run)

    def allows(self, user: Any, context: dict[str, str]) -> bool:
        return True if self.allowed is None else bool(self.allowed(user, context))

    def scope_for(self, ctx: RunContext) -> str | None:
        return self.scope(ctx) if callable(self.scope) else self.scope

    def resource(self) -> dict[str, Any]:
        attributes: dict[str, Any] = {"title": self.title}
        for name in ("section", "aliases", "keys"):
            if getattr(self, name) is not None:
                attributes[name] = getattr(self, name)
        attributes["needs"] = list(self.needs)
        attributes["arguments"] = self.arguments
        if self.steps is not None:
            attributes["steps"] = self.steps
        attributes["undoable"] = self.undoable
        return {"type": "commands", "id": self.id, "attributes": attributes}


class Registry:
    """The commands of a host, in the order of registration."""

    def __init__(self) -> None:
        self.commands: dict[str, Command] = {}

    def command(self, id: str, title: str, **options: Any) -> Callable[[Callable[..., Any]], Any]:
        """Registers the function as the `run` of a command, and gives the function back."""

        def register(run: Callable[..., Any]) -> Callable[..., Any]:
            self.commands[id] = Command(id=id, title=title, run=run, **options)
            return run

        return register

    def get(self, id: str) -> Command:
        if id not in self.commands:
            raise not_found(f"Command {id}")
        return self.commands[id]

    def __iter__(self) -> Iterator[Command]:
        return iter(self.commands.values())


registry = Registry()
command = registry.command
