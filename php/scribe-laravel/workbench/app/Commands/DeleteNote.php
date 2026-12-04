<?php

declare(strict_types=1);

namespace Workbench\App\Commands;

use Scribe\Laravel\Facades\Scribe;
use Scribe\Laravel\Invocation;
use Workbench\App\Note;

final class DeleteNote extends NoteCommand
{
    public string $id = 'note.delete';

    public string $title = 'Delete the note';

    public array $needs = ['note'];

    public bool $undoable = true;

    public function handle(Invocation $run): mixed
    {
        $note = Note::query()->findOrFail($run->context['note']);
        Scribe::ifMatch($note);
        $before = $note->getAttributes();
        $note->delete();
        Scribe::record($note, $before, null);

        return null;
    }
}
