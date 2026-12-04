<?php

declare(strict_types=1);

namespace Scribe\Laravel;

use Illuminate\Database\Eloquent\Model;

/** The default reverter: it writes an Eloquent model that has a `version` column. */
final class EloquentReverter implements Reverter
{
    /** @param  class-string<Model>  $class */
    public function __construct(private readonly string $class) {}

    public function version(string $id): ?int
    {
        $version = $this->class::query()->whereKey($id)->value('version');

        return $version === null ? null : (int) $version;
    }

    public function put(string $id, array $fields, int $version): void
    {
        $model = $this->class::query()->find($id) ?? (new $this->class)->forceFill([(new $this->class)->getKeyName() => $id]);
        $model->forceFill([...$fields, 'version' => $version])->save();
    }

    public function remove(string $id): void
    {
        $this->class::query()->find($id)?->delete();
    }
}
