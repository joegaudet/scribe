<?php

declare(strict_types=1);

namespace Workbench\App\Commands;

use Scribe\Laravel\Facades\Scribe;
use Scribe\Laravel\Invocation;
use Workbench\App\Note;

final class RenameNote extends NoteCommand
{
    public string $id = 'note.rename';

    public string $title = 'Rename the note';

    public array $needs = ['note'];

    public bool $undoable = true;

    public function arguments(): array
    {
        return $this->titleSchema();
    }

    public function handle(Invocation $run): mixed
    {
        $note = Note::query()->findOrFail($run->context['note']);
        Scribe::ifMatch($note);
        $before = $note->getAttributes();
        $note->update(['title' => $run->arguments['title']]);
        Scribe::record($note, $before, $note->getAttributes());

        return null;
    }
}
