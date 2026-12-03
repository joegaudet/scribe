<?php

declare(strict_types=1);

namespace Scribe\Laravel\Http;

use Illuminate\Http\Request;
use Scribe\Laravel\ScribeException;

/**
 * The request headers of the command log (ADR 0009, ADR 0010). The rules are the same as
 * `readCommandHeaders()` of `@scribe-ts/protocol`.
 */
final class CommandHeaders
{
    // Strict, because the history panel shows the id as a label and the server routes by the scope.
    private const ID = '/^[a-z][A-Za-z0-9_.]{0,199}$/';

    private const SCOPE = '/^[a-z][a-z_-]{0,49}:\d{1,20}$/';

    private const UUID = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i';

    private const VERSION = '/^(?:W\/)?"?(\d{1,15})"?$/';

    public function __construct(
        public readonly ?string $command = null,
        public readonly ?string $scope = null,
        public readonly ?string $group = null,
        public readonly ?string $clientId = null,
        public readonly ?int $ifMatch = null,
    ) {}

    /** Reads the four headers. A malformed header gives 400 `bad-header`, with each error. */
    public static function fromRequest(Request $request): self
    {
        return self::read(fn (string $name) => $request->headers->get($name));
    }

    /** @param  callable(string): (string|null)  $get */
    public static function read(callable $get): self
    {
        $errors = [];
        [$command, $scope] = self::command($get('X-Command'), $errors);
        $group = self::uuid('X-Command-Group', $get('X-Command-Group'), $errors);
        $clientId = self::uuid('X-Command-Client-Id', $get('X-Command-Client-Id'), $errors);
        $ifMatch = self::ifMatch($get('If-Match'), $errors);
        if ($errors !== []) {
            throw new ScribeException(400, $errors);
        }

        return new self($command, $scope, $group, $clientId, $ifMatch);
    }

    /** @return array{0: string|null, 1: string|null} */
    private static function command(?string $value, array &$errors): array
    {
        if (self::blank($value)) {
            return [null, null];
        }
        $parts = array_map('trim', explode(';', $value));
        $id = array_shift($parts);
        $scope = null;
        $ok = preg_match(self::ID, $id) === 1 && count($parts) <= 1;
        if ($ok && count($parts) === 1) {
            $ok = preg_match('/^scope=(.*)$/', $parts[0], $match) === 1 && preg_match(self::SCOPE, $match[1]) === 1;
            $scope = $match[1] ?? null;
        }
        if (! $ok) {
            $errors[] = self::bad('X-Command', 'Expected <command.id> or <command.id>; scope=<kind>:<id>.');

            return [null, null];
        }

        return [$id, $scope];
    }

    private static function uuid(string $header, ?string $value, array &$errors): ?string
    {
        if (self::blank($value)) {
            return null;
        }
        if (preg_match(self::UUID, trim($value)) !== 1) {
            $errors[] = self::bad($header, 'Expected a UUID.');

            return null;
        }

        return strtolower(trim($value));
    }

    private static function ifMatch(?string $value, array &$errors): ?int
    {
        if (self::blank($value) || trim($value) === '*') {
            return null;
        }
        $value = trim($value);
        $weak = str_starts_with($value, 'W/');
        $text = preg_replace('/^W\//', '', $value);
        // A quote on one side only is malformed. A weak tag must have quotes.
        $quoted = strlen($text) > 1 && str_starts_with($text, '"') && str_ends_with($text, '"');
        if (preg_match(self::VERSION, $value, $match) !== 1
            || str_starts_with($text, '"') !== str_ends_with($text, '"')
            || ($weak && ! $quoted)) {
            $errors[] = self::bad('If-Match', 'Expected a version: 2, "2" or W/"2".');

            return null;
        }

        return (int) $match[1];
    }

    private static function blank(?string $value): bool
    {
        return $value === null || trim($value) === '';
    }

    private static function bad(string $header, string $detail): array
    {
        return JsonApi::error(400, 'bad-header', 'Bad header', ['detail' => $detail, 'source' => ['header' => $header]]);
    }
}
