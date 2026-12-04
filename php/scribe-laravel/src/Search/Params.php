<?php

declare(strict_types=1);

namespace Scribe\Laravel\Search;

/** Collects the bindings of one statement. `p($value)` gives a new named placeholder. */
final class Params
{
    /** @var array<string, mixed> */
    public array $values = [];

    public function p(mixed $value): string
    {
        $name = 'p'.(count($this->values) + 1);
        // PDO sends false as an empty string, and Postgres refuses that as a boolean.
        $this->values[$name] = is_bool($value) ? ($value ? 'true' : 'false') : $value;

        return ":{$name}";
    }
}
