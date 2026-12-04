<?php

declare(strict_types=1);

// - Pinecone upsert: https://docs.pinecone.io/reference/api/latest/data-plane/upsert
// - Pinecone delete: https://docs.pinecone.io/reference/api/latest/data-plane/delete

namespace Scribe\Laravel\Indexing;

use Closure;
use Illuminate\Support\Facades\Http;

/** Pinecone: the host `embed()` makes the vector of each document (ADR 0004). */
final class PineconeEngine implements Engine
{
    /**
     * @param  string  $host  The host of the index, for example `https://books-abc.svc.pinecone.io`.
     * @param  Closure(string): list<float>  $embed  The embedder of the host. Scribe ships no model.
     * @param  Closure(array): string  $text  The text of a document to embed.
     */
    public function __construct(
        private readonly string $host,
        private readonly string $apiKey,
        private readonly Closure $embed,
        private readonly Closure $text,
        private readonly ?string $namespace = null,
        private readonly string $apiVersion = '2026-07',
    ) {}

    public function upsert(array $documents): void
    {
        // One request takes 1000 vectors at most: keep the batch size of the indexer below it.
        $this->post('/vectors/upsert', ['vectors' => array_map(fn (array $doc) => [
            'id' => $doc['id'],
            'values' => ($this->embed)(($this->text)($doc)),
            'metadata' => (object) self::metadata($doc),
        ], $documents)]);
    }

    public function delete(array $ids): void
    {
        $this->post('/vectors/delete', ['ids' => $ids]);
    }

    private function post(string $path, array $body): void
    {
        $namespace = $this->namespace === null ? [] : ['namespace' => $this->namespace];
        Failed::unless('pinecone', Http::withHeaders(['Api-Key' => $this->apiKey, 'X-Pinecone-Api-Version' => $this->apiVersion])
            ->post(rtrim($this->host, '/').$path, [...$namespace, ...$body]));
    }

    /** Pinecone metadata: a string, a number, a boolean, or a list of strings. */
    private static function metadata(array $doc): array
    {
        return array_filter($doc, fn (mixed $value, string $key) => $key !== 'id' && ! str_starts_with($key, '$') && (
            is_string($value) || is_int($value) || is_float($value) || is_bool($value)
            || (is_array($value) && array_is_list($value) && array_filter($value, fn ($v) => ! is_string($v)) === [])
        ), ARRAY_FILTER_USE_BOTH);
    }
}
