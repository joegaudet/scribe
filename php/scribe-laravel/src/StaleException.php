<?php

declare(strict_types=1);

namespace Scribe\Laravel;

/** A record is not at the expected version. Scribe answers 409 `stale` (ADR 0009). */
final class StaleException extends ScribeException
{
    /** @param  array{actor: array{id: string}|null, seq: int|null, version: int|null}  $meta */
    public static function withMeta(array $meta, string $title = 'The record changed'): self
    {
        return self::make(409, 'stale', $title, ['meta' => $meta]);
    }
}
