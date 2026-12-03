<?php

declare(strict_types=1);

// - Elasticsearch bulk: https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-bulk
// - OpenSearch bulk: https://docs.opensearch.org/latest/api-reference/document-apis/bulk/

namespace Scribe\Laravel\Indexing;

use Illuminate\Support\Facades\Http;
use RuntimeException;

/** Elasticsearch and OpenSearch: the `_bulk` API with `index` and `delete` actions. */
final class ElasticsearchEngine implements Engine
{
    /**
     * @param  string  $url  The cluster URL, for example `http://localhost:9200`.
     * @param  array<string, string>  $headers  For example `['Authorization' => 'ApiKey <key>']`.
     * @param  string|null  $refresh  The `refresh` parameter of the bulk API: `true`, `false` or `wait_for`.
     */
    public function __construct(
        private readonly string $url,
        private readonly string $index,
        private readonly array $headers = [],
        private readonly ?string $refresh = null,
    ) {}

    public function upsert(array $documents): void
    {
        // An index action adds or replaces the document with the same _id.
        $this->bulk(array_merge(...array_map(fn (array $doc) => [['index' => ['_id' => $doc['id']]], $doc], $documents)));
    }

    public function delete(array $ids): void
    {
        $this->bulk(array_map(fn (string $id) => ['delete' => ['_id' => $id]], $ids));
    }

    private function bulk(array $lines): void
    {
        // The last line must end with a newline.
        $body = implode('', array_map(fn (array $line) => json_encode($line, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)."\n", $lines));
        $query = $this->refresh === null ? '' : '?'.http_build_query(['refresh' => $this->refresh]);
        $answer = Failed::unless('elasticsearch', Http::withHeaders($this->headers)
            ->withBody($body, 'application/x-ndjson')
            ->post(rtrim($this->url, '/').'/'.rawurlencode($this->index)."/_bulk{$query}"))->json();
        if (! ($answer['errors'] ?? false)) {
            return;
        }
        foreach ($answer['items'] as $item) {
            foreach ($item as $action => $result) {
                // A delete of a missing document gives 404: the document is not in the index, as wanted.
                if (isset($result['error']) && ! ($action === 'delete' && $result['status'] === 404)) {
                    throw new RuntimeException('elasticsearch: '.($result['error']['reason'] ?? 'a bulk action failed'));
                }
            }
        }
    }
}
