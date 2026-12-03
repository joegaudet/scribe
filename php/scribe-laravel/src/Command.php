<?php

declare(strict_types=1);

namespace Scribe\Laravel;

use stdClass;

/**
 * One command of the palette (ADR 0011). A host extends this class, sets the properties and
 * writes `handle()`. Register the class with `Scribe::commands([...])`.
 */
abstract class Command
{
    /** The dotted id, for example `note.rename`. */
    public string $id;

    public string $title;

    public ?string $section = null;

    /** @var list<string> Extra words for the fuzzy scorer. */
    public array $aliases = [];

    /** @var list<string> Key bindings, for example `Mod+Shift+A`. */
    public array $keys = [];

    /** @var list<string> The context keys that the command needs, for example `['note']`. */
    public array $needs = [];

    /** @var list<array{name: string, title: string, source: string, index?: string, preview?: bool}> */
    public array $steps = [];

    /** True when a run writes and the log keeps it, so the user can undo it. */
    public bool $undoable = false;

    /** A Gate ability. When it is set, the Gate must allow the user (ADR 0012). */
    public ?string $ability = null;

    /** The JSON Schema of the arguments. The default takes no arguments. */
    public function arguments(): array
    {
        return ['type' => 'object', 'properties' => new stdClass];
    }

    /** The policy hook. The Gate ability and the global hooks of `Scribe::authorize()` run first. */
    public function allowed(mixed $user, array $context): bool
    {
        return true;
    }

    /** The scope of a logged write, for example `notes:1`, when `X-Command` has no scope. */
    public function scope(array $context): ?string
    {
        return null;
    }

    /**
     * All options of a step for the typed text. Scribe cuts them into pages.
     *
     * @return iterable<array{label: string, value: string, description?: string, kind?: string, preview?: array<string, mixed>}>
     */
    public function options(string $step, string $q, mixed $user): iterable
    {
        return [];
    }

    /**
     * Runs the command. Give the result, or a queued job that uses `TracksRun` (ADR 0013).
     * Call `Scribe::record()` next to each write.
     */
    abstract public function handle(Invocation $run): mixed;
}
