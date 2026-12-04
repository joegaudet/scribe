<?php

declare(strict_types=1);

namespace Scribe\Laravel\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One change of a logged write: a create, an update or a delete of one record. */
final class LoggedChange extends Model
{
    public $timestamps = false;

    protected $table = 'scribe_changes';

    protected $guarded = [];

    protected $casts = ['version_before' => 'integer', 'version_after' => 'integer', 'undo_version' => 'integer'];

    public function command(): BelongsTo
    {
        return $this->belongsTo(LoggedCommand::class, 'command_id');
    }

    /** The change as the protocol writes it. `before` and `after` stay JSON objects. */
    public function toProtocol(): array
    {
        return [
            'model' => $this->model,
            'objectId' => $this->object_id,
            'op' => $this->op,
            'before' => $this->before === null ? null : json_decode($this->before),
            'after' => $this->after === null ? null : json_decode($this->after),
            'versionBefore' => $this->version_before,
            'versionAfter' => $this->version_after,
        ];
    }

    /** The fields of `before` or `after` as an array. */
    public function fields(string $side): array
    {
        return json_decode($this->{$side} ?? '{}', true) ?? [];
    }
}
