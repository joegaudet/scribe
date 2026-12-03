<?php

declare(strict_types=1);

namespace Scribe\Laravel\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Scribe\Laravel\Http\JsonApi;
use Scribe\Laravel\Scribe;
use Scribe\Laravel\ScribeException;

/** `POST /search-tokens`: a scoped key for a hosted engine (ADR 0002). */
final class TokenController
{
    public function __construct(private readonly Scribe $scribe) {}

    public function store(Request $request): JsonResponse
    {
        $attributes = JsonApi::body($request)->data->attributes ?? null;
        $provider = is_scalar($attributes->provider ?? null) ? (string) $attributes->provider : '';
        $index = is_scalar($attributes->index ?? null) ? (string) $attributes->index : '';
        $tokens = $this->scribe->tokenConfig();
        if ($tokens === null || ! $tokens->configured($provider)) {
            throw ScribeException::notFound("Token minting for {$provider}");
        }
        if (! in_array($index, $tokens->indexes, true)) {
            throw ScribeException::notFound("Index {$index}");
        }
        $user = $this->scribe->user($request);
        if ($tokens->allowed !== null && ! ($tokens->allowed)($user, $provider, $index)) {
            throw ScribeException::forbidden();
        }
        $expiresAt = Carbon::now()->getTimestamp() + $tokens->ttl;

        return JsonApi::response(201, ['data' => [
            'type' => 'search-tokens',
            'id' => "{$provider}:{$index}:{$this->scribe->actorId($user)}",
            'attributes' => [
                'provider' => $provider,
                'index' => $index,
                'token' => $tokens->mint($provider, $index, $user, $expiresAt),
                'expiresAt' => Carbon::createFromTimestampUTC($expiresAt)->toIso8601ZuluString(),
            ],
        ]]);
    }
}
