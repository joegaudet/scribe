<?php

declare(strict_types=1);

namespace Scribe\Laravel;

use Illuminate\Http\JsonResponse;
use RuntimeException;
use Scribe\Laravel\Http\JsonApi;

/** An error that Scribe answers as a JSON:API error document. */
class ScribeException extends RuntimeException
{
    /** @param  list<array<string, mixed>>  $errors */
    public function __construct(public readonly int $status, public readonly array $errors)
    {
        parent::__construct((string) ($errors[0]['title'] ?? 'error'));
    }

    public static function make(int $status, string $code, string $title, array $extra = []): static
    {
        return new static($status, [JsonApi::error($status, $code, $title, $extra)]);
    }

    public static function notFound(string $what): static
    {
        return static::make(404, 'not-found', "{$what} does not exist");
    }

    public static function forbidden(): static
    {
        return static::make(403, 'forbidden', 'Not allowed');
    }

    public function render(): JsonResponse
    {
        return JsonApi::response($this->status, ['errors' => $this->errors]);
    }
}
