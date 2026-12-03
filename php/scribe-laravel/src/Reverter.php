<?php

declare(strict_types=1);

namespace Scribe\Laravel;

/**
 * Writes the records of one model for undo and redo (ADR 0010). The reverter writes through the
 * host's own code. Scribe gives the version of each write.
 */
interface Reverter
{
    /** The version of the record now, or null when it does not exist. */
    public function version(string $id): ?int;

    /** Writes the fields to the record, and makes the record when it does not exist. */
    public function put(string $id, array $fields, int $version): void;

    public function remove(string $id): void;
}
