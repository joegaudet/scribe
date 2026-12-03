<?php

declare(strict_types=1);

namespace Scribe\Laravel;

use Illuminate\Support\ServiceProvider;

/**
 * Loads Scribe into a Laravel app. Milestone M11 adds the command classes, the command log, the
 * search route, key minting and the indexers.
 */
final class ScribeServiceProvider extends ServiceProvider
{
    public const VERSION = '0.0.0';
}
