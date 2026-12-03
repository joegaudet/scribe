<?php

declare(strict_types=1);

namespace Workbench\App\Commands;

use Scribe\Laravel\Command;

/** The commands of the conformance app write in one scope, `notes:1`. */
abstract class NoteCommand extends Command
{
    public function scope(array $context): ?string
    {
        return 'notes:1';
    }

    protected function titleSchema(): array
    {
        return ['type' => 'object', 'properties' => ['title' => ['type' => 'string', 'minLength' => 1, 'maxLength' => 80]], 'required' => ['title']];
    }
}
