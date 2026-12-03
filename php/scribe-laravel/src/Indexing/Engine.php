<?php

declare(strict_types=1);

namespace Scribe\Laravel\Indexing;

/** One search engine of an indexer (ADR 0020). */
interface Engine
{
    /**
     * Inserts the documents, or replaces the documents with the same ids.
     *
     * @param  list<array<string, mixed>>  $documents  Each document has a string `id`.
     */
    public function upsert(array $documents): void;

    /** @param  list<string>  $ids */
    public function delete(array $ids): void;
}
