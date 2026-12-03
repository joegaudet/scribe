<?php

declare(strict_types=1);

namespace Workbench\App\Commands;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Scribe\Laravel\Jobs\TracksRun;
use Workbench\App\Note;

/**
 * The job of `note.export`, in two steps. The first step writes the progress 0.5 and queues the
 * second step. The second step writes the result.
 */
final class ExportNotesJob implements ShouldQueue
{
    use Dispatchable, Queueable, TracksRun;

    public function __construct(public int $step = 1) {}

    public function handle(): void
    {
        if ($this->step === 1) {
            $this->progress(0.5);
            $next = new self(2);
            $next->scribeRun = $this->scribeRun;
            dispatch($next);

            return;
        }
        $this->finish(['count' => Note::query()->count()]);
    }
}
