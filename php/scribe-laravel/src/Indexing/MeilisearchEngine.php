<?php

declare(strict_types=1);

// - Meilisearch add or replace documents:
//   https://www.meilisearch.com/docs/reference/api/documents/add-or-replace-documents
// - Meilisearch delete documents by batch:
//   https://www.meilisearch.com/docs/reference/api/documents/delete-documents-by-batch
// - Meilisearch get task: https://www.meilisearch.com/docs/reference/api/async-task-management/get-task

namespace Scribe\Laravel\Indexing;

use Illuminate\Support\Facades\Http;
use RuntimeException;

/** Meilisearch: add or replace, and delete by batch. By default it waits for each task. */
final class MeilisearchEngine implements Engine
{
    /**
     * @param  string  $url  For example `http://localhost:7700`.
     * @param  string  $apiKey  A key that can add and delete documents. Keep it on the server.
     * @param  bool  $wait  True: wait until the task of each request is done, and throw if it failed.
     * @param  int  $pollMs  The time between two checks of a task, in milliseconds.
     */
    public function __construct(
        private readonly string $url,
        private readonly string $apiKey,
        private readonly string $index,
        private readonly string $primaryKey = 'id',
        private readonly bool $wait = true,
        private readonly int $pollMs = 100,
    ) {}

    public function upsert(array $documents): void
    {
        $this->send("{$this->base()}?".http_build_query(['primaryKey' => $this->primaryKey]), $documents);
    }

    public function delete(array $ids): void
    {
        $this->send("{$this->base()}/delete-batch", $ids);
    }

    private function send(string $url, array $body): void
    {
        $task = Failed::unless('meilisearch', Http::withToken($this->apiKey)->post($url, $body))->json('taskUid');
        while ($this->wait) {
            $state = Failed::unless('meilisearch', Http::withToken($this->apiKey)->get(rtrim($this->url, '/')."/tasks/{$task}"))->json();
            if ($state['status'] === 'succeeded') {
                return;
            }
            if (in_array($state['status'], ['failed', 'canceled'], true)) {
                throw new RuntimeException("meilisearch: task {$task} {$state['status']}: ".($state['error']['message'] ?? ''));
            }
            usleep($this->pollMs * 1000);
        }
    }

    private function base(): string
    {
        return rtrim($this->url, '/').'/indexes/'.rawurlencode($this->index).'/documents';
    }
}
