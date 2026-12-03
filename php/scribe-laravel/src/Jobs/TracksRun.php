<?php

declare(strict_types=1);

namespace Scribe\Laravel\Jobs;

use Scribe\Laravel\Http\JsonApi;
use Scribe\Laravel\Models\CommandRun;
use Throwable;

/**
 * For a queued job that a command gives from `handle()` (ADR 0013). Scribe sets `$scribeRun`
 * before it dispatches the job. The job writes its progress and its result to the run, and the
 * client polls the run.
 */
trait TracksRun
{
    /** The id of the run. */
    public ?string $scribeRun = null;

    /** Sets the run to `running` with a progress from 0 to 1. */
    protected function progress(?float $progress): void
    {
        $this->updateRun(['status' => 'running', 'progress' => $progress]);
    }

    /** Sets the run to `done` with its result. */
    protected function finish(mixed $result, ?float $progress = 1.0): void
    {
        $this->updateRun(['status' => 'done', 'progress' => $progress, 'result' => json_encode($result, JSON_UNESCAPED_UNICODE)]);
    }

    /** Laravel calls this when the job fails. The run gets the status `failed`. */
    public function failed(?Throwable $exception = null): void
    {
        $error = JsonApi::error(500, 'command-failed', 'The command failed');
        $this->updateRun(['status' => 'failed', 'error' => json_encode($error)]);
    }

    private function updateRun(array $attributes): void
    {
        CommandRun::query()->whereKey($this->scribeRun)->update($attributes);
    }
}
