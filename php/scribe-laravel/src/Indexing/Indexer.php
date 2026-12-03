<?php

declare(strict_types=1);

namespace Scribe\Laravel\Indexing;

use Closure;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;

/**
 * The indexer of one model (ADR 0020): a document mapper, upsert and delete in batches, and a
 * reindex task. `Scribe::indexer()` also adds the model hooks, so each write updates the engine.
 */
final class Indexer
{
    /**
     * @param  class-string<Model>  $model
     * @param  Closure(Model): array<string, mixed>  $map  Makes the document of a record. Leave out each field that a user may not find.
     * @param  int  $batchSize  The number of documents in one request.
     */
    public function __construct(
        public readonly string $model,
        private readonly Engine $engine,
        private readonly Closure $map,
        public readonly int $batchSize = 100,
    ) {}

    /** @param  iterable<Model>  $records */
    public function upsert(iterable $records): void
    {
        foreach (collect($records)->chunk($this->batchSize) as $batch) {
            $this->engine->upsert($batch->map($this->map)->values()->all());
        }
    }

    /** @param  list<string>  $ids */
    public function delete(array $ids): void
    {
        foreach (array_chunk($ids, $this->batchSize) as $batch) {
            $this->engine->delete($batch);
        }
    }

    /**
     * Sends all records again, one batch at a time. After each batch it gives the progress from 0
     * to 1 to `$progress`. In a queued job of a command (`TracksRun`), that is the job hook:
     * `$indexer->reindex(fn ($p) => $this->progress($p))`.
     *
     * @param  (Closure(float): void)|null  $progress
     * @return int The number of records.
     */
    public function reindex(?Closure $progress = null): int
    {
        $query = $this->model::query();
        $total = $query->count();
        $count = 0;
        $query->chunkById($this->batchSize, function (Collection $batch) use (&$count, $total, $progress) {
            $this->upsert($batch);
            $count += $batch->count();
            if ($progress !== null) {
                $progress(min(1.0, $count / $total));
            }
        });
        if ($total === 0 && $progress !== null) {
            $progress(1.0);
        }

        return $count;
    }

    /** Adds the model hooks: a save upserts, and a delete deletes, after the commit of the write. */
    public function observe(): void
    {
        $later = fn (Model $model, Closure $work) => $model->getConnection()->afterCommit($work);
        $this->model::saved(fn (Model $model) => $later($model, fn () => $this->upsert([$model])));
        $this->model::deleted(fn (Model $model) => $later($model, fn () => $this->delete([(string) $model->getKey()])));
    }
}
