<?php

declare(strict_types=1);

namespace Workbench\App\Commands;

use Scribe\Laravel\Facades\Scribe;
use Scribe\Laravel\Invocation;
use Workbench\App\Note;

final class CreateNote extends NoteCommand
{
    public string $id = 'note.create';

    public string $title = 'Create a note';

    public bool $undoable = true;

    public function arguments(): array
    {
        return $this->titleSchema();
    }

    public function handle(Invocation $run): mixed
    {
        // The next free id, so that a new note after a reset is always note 4.
        $note = new Note(['id' => (int) Note::query()->max('id') + 1, 'title' => $run->arguments['title'], 'body' => '']);
        $note->save();
        Scribe::record($note, null, $note->getAttributes());

        return ['id' => (string) $note->id];
    }
}
