<?php

declare(strict_types=1);

// - Algolia batch: https://www.algolia.com/doc/rest-api/search/batch/
// - Algolia get task: https://www.algolia.com/doc/rest-api/search/get-task/
// - Algolia delete a record: https://www.algolia.com/doc/rest-api/search/delete-object/

namespace Scribe\Laravel\Indexing;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;

/** Algolia: a batch of `addObject` (it replaces the record with the same `objectID`), and a delete for each id. */
final class AlgoliaEngine implements Engine
{
    /**
     * @param  string  $apiKey  A key with the ACL addObject and deleteObject. Keep it on the server.
     * @param  bool  $wait  True: wait until each task is published.
     * @param  int  $pollMs  The time between two checks of a task, in milliseconds.
     */
    public function __construct(
        private readonly string $appId,
        private readonly string $apiKey,
        private readonly string $index,
        private readonly bool $wait = true,
        private readonly int $pollMs = 100,
    ) {}

    public function upsert(array $documents): void
    {
        $requests = array_map(function (array $doc) {
            $id = $doc['id'];
            unset($doc['id']);

            return ['action' => 'addObject', 'body' => ['objectID' => $id, ...$doc]];
        }, $documents);
        $this->settle(Failed::unless('algolia', $this->http()->post("{$this->base()}/batch", ['requests' => $requests]))->json('taskID'));
    }

    public function delete(array $ids): void
    {
        // The batch page does not document the body of deleteObject, so each id has a request.
        foreach ($ids as $id) {
            $this->settle(Failed::unless('algolia', $this->http()->delete("{$this->base()}/".rawurlencode($id)))->json('taskID'));
        }
    }

    private function settle(int $task): void
    {
        while ($this->wait && Failed::unless('algolia', $this->http()->get("{$this->base()}/task/{$task}"))->json('status') !== 'published') {
            usleep($this->pollMs * 1000);
        }
    }

    private function http(): PendingRequest
    {
        return Http::withHeaders(['x-algolia-application-id' => $this->appId, 'x-algolia-api-key' => $this->apiKey]);
    }

    private function base(): string
    {
        return "https://{$this->appId}.algolia.net/1/indexes/".rawurlencode($this->index);
    }
}
