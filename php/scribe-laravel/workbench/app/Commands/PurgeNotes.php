<?php

declare(strict_types=1);

namespace Workbench\App\Commands;

use Scribe\Laravel\Facades\Scribe;
use Scribe\Laravel\Invocation;
use Workbench\App\Note;

final class PurgeNotes extends NoteCommand
{
    public string $id = 'admin.purge';

    public string $title = 'Delete all notes';

    public bool $undoable = true;

    /** The Gate adapter of ADR 0012: only Ada has this ability. */
    public ?string $ability = 'admin-purge';

    public function handle(Invocation $run): mixed
    {
        foreach (Note::query()->orderBy('id')->get() as $note) {
            $before = $note->getAttributes();
            $note->delete();
            Scribe::record($note, $before, null);
        }

        return null;
    }
}
