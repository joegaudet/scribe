<?php

declare(strict_types=1);

namespace Workbench\App\Commands;

use Scribe\Laravel\Command;
use Scribe\Laravel\Invocation;

final class ExportNotes extends Command
{
    public string $id = 'note.export';

    public string $title = 'Export the notes';

    public function handle(Invocation $run): mixed
    {
        return new ExportNotesJob;
    }
}
