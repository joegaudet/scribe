import pytest

from scribe_django._core.protocol import parse_command_header, parse_if_match, read_headers


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        (None, None),
        ("", None),
        ("note.rename", ("note.rename", None)),
        ("note.rename; scope=notes:1", ("note.rename", "notes:1")),
    ],
)
def test_command_header(value, expected):
    parsed = parse_command_header(value)
    assert (parsed and (parsed.id, parsed.scope)) == expected


@pytest.mark.parametrize("value", ["Note", "note.rename; scope=notes", "a; scope=x:1; b=2"])
def test_command_header_malformed(value):
    with pytest.raises(ValueError):
        parse_command_header(value)


@pytest.mark.parametrize(
    ("value", "expected"),
    [(None, None), ("*", None), ("2", 2), ('"2"', 2), ('W/"2"', 2)],
)
def test_if_match(value, expected):
    assert parse_if_match(value) == expected


@pytest.mark.parametrize("value", ['"2', "W/2", "abc"])
def test_if_match_malformed(value):
    with pytest.raises(ValueError):
        parse_if_match(value)


def test_read_headers_lists_each_error():
    headers = {"x-command-group": "nope", "if-match": "x"}
    result = read_headers(headers.get)
    assert [e["source"]["header"] for e in result.errors] == ["X-Command-Group", "If-Match"]
    assert result.errors[0]["code"] == "bad-header"


def test_read_headers_lower_cases_uuids():
    group = "AAAAAAAA-0000-4000-8000-000000000001"
    result = read_headers({"x-command-group": group}.get)
    assert result.errors == []
    assert result.group == group.lower()
