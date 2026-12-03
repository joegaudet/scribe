"""Policy hooks (ADR 0012). A hook is `allowed(user, context) -> bool`."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any


def permissions(*perms: str) -> Callable[[Any, dict[str, str]], bool]:
    """A hook that allows a user with each of the Django permissions, for example
    `@command("admin.purge", "Delete all notes", allowed=permissions("notes.delete_note"))`.
    """

    def allowed(user: Any, context: dict[str, str]) -> bool:
        return bool(user is not None and user.has_perms(perms))

    return allowed
