"""The check of the arguments of a run against the JSON Schema of the command (ADR 0011)."""

from __future__ import annotations

from typing import Any

from jsonschema import Draft202012Validator

from .protocol import Error, error

_POINTER = "/data/attributes/arguments"


def _escape(part: Any) -> str:
    return str(part).replace("~", "~0").replace("/", "~1")


def check_arguments(schema: dict[str, Any], value: Any) -> list[Error]:
    """One `invalid-arguments` error for each problem, with a pointer at the field."""
    problems: list[Error] = []
    for problem in Draft202012Validator(schema).iter_errors(value):
        path = [_escape(part) for part in problem.absolute_path]
        fields = [path]
        if problem.validator == "required" and isinstance(problem.instance, dict):
            # The error of `required` is on the object, so name each missing field.
            missing = [name for name in problem.validator_value if name not in problem.instance]
            fields = [[*path, _escape(name)] for name in missing]
        for parts in fields:
            pointer = "/".join([_POINTER, *parts])
            name = "/".join(parts) or "arguments"
            problems.append(
                error(
                    422,
                    "invalid-arguments",
                    "Invalid argument",
                    detail=f"{name}: {problem.message}",
                    source={"pointer": pointer},
                )
            )
    return problems
