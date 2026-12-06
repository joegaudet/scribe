"""The log tables of scribe-fastapi have each column and index of the Django migration."""

import ast
from pathlib import Path

from sqlalchemy import create_engine, inspect

from scribe_fastapi.models import CommandLog, CommandRun, metadata

MIGRATION = (
    Path(__file__).resolve().parents[2]
    / "scribe-django/src/scribe_django/migrations/0001_initial.py"
)
TABLES = {
    "CommandLog": "scribe_command_log",
    "CommandChange": "scribe_command_change",
    "CommandRun": "scribe_command_run",
}


def _keywords(call):
    return {k.arg: k.value for k in call.keywords}


def django_tables():
    """{table: (columns {name: nullable}, indexes {columns}, unique {columns})} of 0001_initial."""
    tables = {}
    for node in ast.walk(ast.parse(MIGRATION.read_text())):
        if not (isinstance(node, ast.Call) and getattr(node.func, "attr", "") == "CreateModel"):
            continue
        model = _keywords(node)
        columns, indexes, unique = {}, set(), set()
        for field in model["fields"].elts:
            name, call = ast.literal_eval(field.elts[0]), field.elts[1]
            options = {
                k: ast.literal_eval(v)
                for k, v in _keywords(call).items()
                if isinstance(v, ast.Constant)
            }
            if call.func.attr == "ForeignKey":
                name = f"{name}_id"
                indexes.add((name,))
            if options.get("db_index"):
                indexes.add((name,))
            columns[name] = bool(options.get("null"))
        options = model.get("options") or ast.Dict(keys=[], values=[])
        for key, value in zip(options.keys, options.values, strict=True):
            for item in value.elts:
                fields = tuple(ast.literal_eval(_keywords(item)["fields"]))
                (unique if ast.literal_eval(key) == "constraints" else indexes).add(fields)
        tables[TABLES[ast.literal_eval(model["name"])]] = (columns, indexes, unique)
    return tables


def test_the_tables_have_each_column_and_index_of_the_django_migration():
    engine = create_engine("sqlite://")
    metadata.create_all(engine)
    found = inspect(engine)
    expected = django_tables()
    assert sorted(expected) == sorted(found.get_table_names())
    for table, (columns, indexes, unique) in expected.items():
        assert {c["name"]: c["nullable"] for c in found.get_columns(table)} == columns
        mine = {tuple(i["column_names"]) for i in found.get_indexes(table)}
        mine_unique = {tuple(u["column_names"]) for u in found.get_unique_constraints(table)}
        assert indexes <= mine, table
        assert unique <= mine_unique, table


def test_the_times_of_the_log_keep_their_time_zone():
    assert CommandLog.__table__.c.created_at.type.timezone
    assert CommandRun.__table__.c.created_at.type.timezone
