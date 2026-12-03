<?php

declare(strict_types=1);

namespace Scribe\Laravel\Indexing;

use Illuminate\Http\Client\Response;
use RuntimeException;

/** The error of an engine request that the engine refused. */
final class Failed
{
    public static function unless(string $engine, Response $response): Response
    {
        if ($response->failed()) {
            throw new RuntimeException("{$engine}: HTTP {$response->status()} {$response->body()}");
        }

        return $response;
    }
}
