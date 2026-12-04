<?php

declare(strict_types=1);

namespace Scribe\Laravel;

/**
 * For an Eloquent model with a `version` column: each save moves the version up by one (ADR
 * 0010). A save that sets the version itself, as a reverter does, keeps that version.
 */
trait Versioned
{
    public static function bootVersioned(): void
    {
        static::creating(function ($model) {
            $model->version ??= 1;
        });
        static::updating(function ($model) {
            if (! $model->isDirty('version')) {
                $model->version = (int) $model->getOriginal('version') + 1;
            }
        });
    }
}
