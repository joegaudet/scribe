<?php

declare(strict_types=1);

namespace Scribe\Laravel;

/** What a command gets when it runs. */
final class Invocation
{
    /**
     * @param  array<string, mixed>  $arguments  The arguments, checked against the JSON Schema.
     * @param  array<string, string>  $context  The context values, for example `['note' => '1']`.
     * @param  int|null  $ifMatch  The version of `If-Match`, or null for no check.
     */
    public function __construct(
        public readonly array $arguments,
        public readonly array $context,
        public readonly mixed $user,
        public readonly ?int $ifMatch,
    ) {}
}
