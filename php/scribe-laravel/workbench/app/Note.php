<?php

declare(strict_types=1);

namespace Workbench\App;

use Illuminate\Database\Eloquent\Model;
use Scribe\Laravel\Versioned;

/** The one model of the conformance app: `id`, `title`, `body`, `version`. */
final class Note extends Model
{
    use Versioned;

    public $timestamps = false;

    protected $guarded = [];

    protected $casts = ['version' => 'integer'];
}
