<?php

declare(strict_types=1);

namespace Scribe\Laravel\Tests;

use Illuminate\Contracts\Queue\ShouldQueue;
use RuntimeException;
use Scribe\Laravel\Jobs\TracksRun;

/** A queued job that always fails. */
final class FailingJob implements ShouldQueue
{
    use TracksRun;

    public function handle(): void
    {
        throw new RuntimeException('no disk');
    }
}
