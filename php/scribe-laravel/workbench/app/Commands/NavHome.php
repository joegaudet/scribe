<?php

declare(strict_types=1);

namespace Workbench\App\Commands;

use Scribe\Laravel\Invocation;

final class NavHome extends NoteCommand
{
    public string $id = 'nav.home';

    public string $title = 'Go to the home page';

    public ?string $section = 'go-to';

    public function handle(Invocation $run): mixed
    {
        return ['href' => '/'];
    }
}
