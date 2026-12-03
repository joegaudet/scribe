<?php

declare(strict_types=1);

// Typesense documents: https://typesense.org/docs/latest/api/documents.html

namespace Scribe\Laravel\Indexing;

use Illuminate\Support\Facades\Http;
use InvalidArgumentException;
use RuntimeException;

/** Typesense: a JSONL import with `action=upsert`, and a delete by an `id` filter. */
final class TypesenseEngine implements Engine
{
    /**
     * @param  string  $url  For example `http://localhost:8108`.
     * @param  string  $apiKey  An admin key: an indexer writes. Keep it on the server.
     */
    public function __construct(
        private readonly string $url,
        private readonly string $apiKey,
        private readonly string $collection,
    ) {}

    public function upsert(array $documents): void
    {
        $body = implode("\n", array_map(fn (array $doc) => json_encode($doc, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), $documents));
        $response = Failed::unless('typesense', Http::withHeaders(['X-TYPESENSE-API-KEY' => $this->apiKey])
            ->withBody($body, 'text/plain')
            ->post("{$this->base()}/import?action=upsert"));
        // The import answers 200 even when a line fails, so each line is checked.
        $errors = array_values(array_filter(
            array_map(fn (string $line) => json_decode($line, true), array_filter(explode("\n", $response->body()), 'trim')),
            fn (?array $line) => ! ($line['success'] ?? false),
        ));
        if ($errors !== []) {
            throw new RuntimeException('typesense: '.count($errors).' documents failed: '.($errors[0]['error'] ?? ''));
        }
    }

    public function delete(array $ids): void
    {
        // Typesense: "To delete multiple documents by ID, you can use filter_by=id: [id1, id2, id3]".
        foreach ($ids as $id) {
            if (! preg_match('/^[A-Za-z0-9_-]+$/', $id)) {
                throw new InvalidArgumentException("typesense: the id {$id} cannot go in a filter");
            }
        }
        $query = http_build_query(['filter_by' => 'id: ['.implode(', ', $ids).']', 'batch_size' => (string) count($ids)]);
        Failed::unless('typesense', Http::withHeaders(['X-TYPESENSE-API-KEY' => $this->apiKey])->delete("{$this->base()}?{$query}"));
    }

    private function base(): string
    {
        return rtrim($this->url, '/').'/collections/'.rawurlencode($this->collection).'/documents';
    }
}
