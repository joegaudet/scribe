<?php

declare(strict_types=1);

namespace Scribe\Laravel\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** One row of the command log: one logged write (ADR 0010). */
final class LoggedCommand extends Model
{
    protected $table = 'scribe_commands';

    protected $guarded = [];

    protected $casts = ['seq' => 'integer', 'undone' => 'boolean', 'response' => 'array'];

    public function changes(): HasMany
    {
        return $this->hasMany(LoggedChange::class, 'command_id')->orderBy('id');
    }
}
