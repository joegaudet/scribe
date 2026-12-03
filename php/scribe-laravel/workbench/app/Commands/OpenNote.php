<?php

declare(strict_types=1);

namespace Workbench\App\Commands;

use Scribe\Laravel\Invocation;
use Workbench\App\Note;

final class OpenNote extends NoteCommand
{
    public string $id = 'note.open';

    public string $title = 'Open a note';

    public array $steps = [['name' => 'note', 'title' => 'Choose a note', 'source' => 'server', 'preview' => true]];

    public function arguments(): array
    {
        return ['type' => 'object', 'properties' => ['note' => ['type' => 'string']], 'required' => ['note']];
    }

    public function options(string $step, string $q, mixed $user): iterable
    {
        $needle = mb_strtolower($q);

        return Note::query()->orderBy('id')->get()
            ->filter(fn (Note $note) => str_contains(mb_strtolower($note->title), $needle))
            ->map(fn (Note $note) => ['label' => $note->title, 'value' => (string) $note->id, 'kind' => 'Note', 'preview' => ['body' => $note->body]])
            ->values();
    }

    public function handle(Invocation $run): mixed
    {
        return ['href' => '/notes/'.$run->arguments['note']];
    }
}
