from scribe_django._core.schema import check_arguments

TITLE = {
    "type": "object",
    "properties": {"title": {"type": "string", "minLength": 1, "maxLength": 80}},
    "required": ["title"],
}


def test_valid_arguments_give_no_errors():
    assert check_arguments(TITLE, {"title": "x"}) == []


def test_a_missing_field_points_at_the_field():
    [error] = check_arguments(TITLE, {})
    assert error["code"] == "invalid-arguments"
    assert error["status"] == "422"
    assert error["source"] == {"pointer": "/data/attributes/arguments/title"}


def test_a_long_field_points_at_the_field():
    [error] = check_arguments(TITLE, {"title": "x" * 81})
    assert error["source"]["pointer"] == "/data/attributes/arguments/title"


def test_arguments_that_are_not_an_object():
    [error] = check_arguments(TITLE, [])
    assert error["source"]["pointer"] == "/data/attributes/arguments"
