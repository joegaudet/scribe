<?php

declare(strict_types=1);

namespace Workbench\App;

use Illuminate\Queue\WorkerOptions;
use Illuminate\Support\Facades\DB;

/** The test-only parts of the conformance app (docs/protocol.md). They do not ship. */
final class ConformanceApp
{
    public const START = [
        ['id' => 1, 'title' => 'Alpha', 'body' => 'one', 'version' => 1],
        ['id' => 2, 'title' => 'Beta', 'body' => 'two', 'version' => 1],
        ['id' => 3, 'title' => 'Gamma', 'body' => 'three', 'version' => 1],
    ];

    /** Puts the store and the log back to the start rows. */
    public static function reset(): void
    {
        foreach (['scribe_changes', 'scribe_commands', 'scribe_runs', 'jobs', 'notes'] as $table) {
            DB::table($table)->delete();
        }
        DB::table('notes')->insert(self::START);
    }

    /**
     * Works one job of the queue, as a queue worker does between two polls. The conformance app
     * does this before each `GET /command-runs/{id}`, so the job steps are the same on each run.
     */
    public static function workOneJob(): void
    {
        app('queue.worker')->runNextJob('database', 'default', new WorkerOptions(sleep: 0, maxTries: 1));
    }
}
