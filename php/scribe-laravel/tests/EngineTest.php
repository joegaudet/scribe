<?php

declare(strict_types=1);

// The engines of the indexers on recorded answers (tests/fixtures/indexers, the same files as the
// Node server). No network: `Http::fake()` gives each answer and keeps each request.

use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Scribe\Laravel\Indexing\AlgoliaEngine;
use Scribe\Laravel\Indexing\ElasticsearchEngine;
use Scribe\Laravel\Indexing\MeilisearchEngine;
use Scribe\Laravel\Indexing\PineconeEngine;
use Scribe\Laravel\Indexing\TypesenseEngine;

function recorded(array ...$answers): void
{
    $sequence = Http::sequence();
    foreach ($answers as [$status, $fixture]) {
        $sequence->push($fixture === '' ? '' : file_get_contents(__DIR__."/fixtures/indexers/{$fixture}"), $status);
    }
    Http::fake(['*' => $sequence]);
}

/** @return list<Request> */
function requests(): array
{
    return Http::recorded()->map(fn (array $pair) => $pair[0])->all();
}

$books = [['id' => '1', 'title' => 'Dune'], ['id' => '2', 'title' => 'Emma']];

describe('typesense', function () use ($books) {
    $engine = fn () => new TypesenseEngine(url: 'http://localhost:8108/', apiKey: 'k', collection: 'books');

    it('imports documents as JSONL with action=upsert', function () use ($engine, $books) {
        recorded([200, 'typesense-import.jsonl']);

        $engine()->upsert($books);

        [$request] = requests();
        expect($request->method())->toBe('POST');
        expect($request->url())->toBe('http://localhost:8108/collections/books/documents/import?action=upsert');
        expect($request->body())->toBe("{\"id\":\"1\",\"title\":\"Dune\"}\n{\"id\":\"2\",\"title\":\"Emma\"}");
        expect($request->header('X-TYPESENSE-API-KEY'))->toBe(['k']);
        expect($request->header('Content-Type'))->toBe(['text/plain']);
    });

    it('throws when a line of the import failed, though the status is 200', function () use ($engine, $books) {
        recorded([200, 'typesense-import-error.jsonl']);

        expect(fn () => $engine()->upsert($books))->toThrow(RuntimeException::class, 'typesense: 1 documents failed: Bad JSON.');
    });

    it('throws on an HTTP error', function () use ($engine, $books) {
        recorded([401, '']);

        expect(fn () => $engine()->upsert($books))->toThrow(RuntimeException::class, 'typesense: HTTP 401');
    });

    it('deletes documents by a filter on the ids', function () use ($engine) {
        recorded([200, '']);

        $engine()->delete(['1', '2']);

        [$request] = requests();
        expect($request->method())->toBe('DELETE');
        parse_str((string) parse_url($request->url(), PHP_URL_QUERY), $query);
        expect(parse_url($request->url(), PHP_URL_PATH))->toBe('/collections/books/documents');
        expect($query)->toBe(['filter_by' => 'id: [1, 2]', 'batch_size' => '2']);
    });

    it('refuses an id that the filter syntax cannot hold', function () use ($engine) {
        Http::fake();

        expect(fn () => $engine()->delete(['1', 'a, b']))->toThrow(InvalidArgumentException::class);
        expect(requests())->toBe([]);
    });
});

describe('meilisearch', function () use ($books) {
    $engine = fn () => new MeilisearchEngine(url: 'http://localhost:7700', apiKey: 'k', index: 'books', pollMs: 0);

    it('adds or replaces documents and waits for the task', function () use ($engine, $books) {
        recorded([202, 'meilisearch-task-enqueued.json'], [200, 'meilisearch-task-processing.json'], [200, 'meilisearch-task-succeeded.json']);

        $engine()->upsert([$books[0]]);

        expect(array_map(fn (Request $r) => "{$r->method()} {$r->url()}", requests()))->toBe([
            'POST http://localhost:7700/indexes/books/documents?primaryKey=id',
            'GET http://localhost:7700/tasks/147',
            'GET http://localhost:7700/tasks/147',
        ]);
        expect(json_decode(requests()[0]->body(), true))->toBe([['id' => '1', 'title' => 'Dune']]);
        expect(requests()[0]->header('Authorization'))->toBe(['Bearer k']);
    });

    it('throws the error of a failed task', function () use ($engine, $books) {
        recorded([202, 'meilisearch-task-enqueued.json'], [200, 'meilisearch-task-failed.json']);

        expect(fn () => $engine()->upsert($books))->toThrow(RuntimeException::class, 'meilisearch: task 147 failed: The primary key inference failed.');
    });

    it('deletes documents by batch', function () use ($engine) {
        recorded([202, 'meilisearch-task-enqueued.json'], [200, 'meilisearch-task-succeeded.json']);

        $engine()->delete(['1', '2']);

        expect(requests()[0]->url())->toBe('http://localhost:7700/indexes/books/documents/delete-batch');
        expect(json_decode(requests()[0]->body(), true))->toBe(['1', '2']);
    });

    it('does not wait when wait is off', function () use ($books) {
        recorded([202, 'meilisearch-task-enqueued.json']);

        (new MeilisearchEngine(url: 'http://localhost:7700', apiKey: 'k', index: 'books', wait: false))->upsert($books);

        expect(requests())->toHaveCount(1);
    });
});

describe('algolia', function () use ($books) {
    it('adds records by objectID in one batch and waits for the task', function () use ($books) {
        recorded([200, 'algolia-batch.json'], [200, 'algolia-task-published.json']);

        (new AlgoliaEngine(appId: 'app', apiKey: 'k', index: 'books', pollMs: 0))->upsert($books);

        expect(array_map(fn (Request $r) => "{$r->method()} {$r->url()}", requests()))->toBe([
            'POST https://app.algolia.net/1/indexes/books/batch',
            'GET https://app.algolia.net/1/indexes/books/task/1514562690001',
        ]);
        expect(json_decode(requests()[0]->body(), true))->toBe(['requests' => [
            ['action' => 'addObject', 'body' => ['objectID' => '1', 'title' => 'Dune']],
            ['action' => 'addObject', 'body' => ['objectID' => '2', 'title' => 'Emma']],
        ]]);
        expect(requests()[0]->header('x-algolia-application-id'))->toBe(['app']);
        expect(requests()[0]->header('x-algolia-api-key'))->toBe(['k']);
    });

    it('deletes each record by its objectID', function () {
        recorded([200, 'algolia-delete.json']);

        (new AlgoliaEngine(appId: 'app', apiKey: 'k', index: 'books', wait: false))->delete(['a/b']);

        expect(requests()[0]->method().' '.requests()[0]->url())->toBe('DELETE https://app.algolia.net/1/indexes/books/a%2Fb');
    });
});

describe('elasticsearch and opensearch', function () use ($books) {
    it('upserts with index actions of the bulk API', function () use ($books) {
        recorded([200, 'elastic-bulk.json']);

        (new ElasticsearchEngine(url: 'http://es:9200/', index: 'books', headers: ['Authorization' => 'ApiKey x'], refresh: 'wait_for'))->upsert($books);

        [$request] = requests();
        expect($request->method().' '.$request->url())->toBe('POST http://es:9200/books/_bulk?refresh=wait_for');
        expect($request->body())->toBe("{\"index\":{\"_id\":\"1\"}}\n{\"id\":\"1\",\"title\":\"Dune\"}\n{\"index\":{\"_id\":\"2\"}}\n{\"id\":\"2\",\"title\":\"Emma\"}\n");
        expect($request->header('Content-Type'))->toBe(['application/x-ndjson']);
        expect($request->header('Authorization'))->toBe(['ApiKey x']);
    });

    it('throws the first error of a bulk answer with errors', function () use ($books) {
        recorded([200, 'elastic-bulk-error.json']);

        expect(fn () => (new ElasticsearchEngine(url: 'http://es:9200', index: 'books'))->upsert($books))->toThrow(RuntimeException::class, 'failed to parse field [year]');
    });

    it('deletes with delete actions, and a missing document is not an error', function () {
        Http::fake(['*' => Http::response('{"took":1,"errors":true,"items":[{"delete":{"_id":"9","status":404,"result":"not_found","error":{"reason":"missing"}}}]}')]);

        (new ElasticsearchEngine(url: 'http://es:9200', index: 'books'))->delete(['9']);

        expect(requests()[0]->body())->toBe("{\"delete\":{\"_id\":\"9\"}}\n");
    });
});

describe('pinecone', function () {
    $engine = fn (?string $namespace = null) => new PineconeEngine(
        host: 'https://books-abc.svc.pinecone.io/', apiKey: 'k',
        embed: fn (string $text) => [strlen($text), 1], text: fn (array $doc) => (string) $doc['title'], namespace: $namespace,
    );

    it('embeds each document with the host embed() and upserts the vectors with metadata', function () use ($engine) {
        recorded([200, 'pinecone-upsert.json']);

        $engine('books')->upsert([
            ['id' => '1', 'title' => 'Dune', 'year' => 1965, 'nested' => ['a' => 1], 'none' => null],
            ['id' => '2', 'title' => 'Foundation', 'tags' => ['a', 'b'], 'mixed' => ['a', 1]],
        ]);

        [$request] = requests();
        expect($request->url())->toBe('https://books-abc.svc.pinecone.io/vectors/upsert');
        expect($request->header('Api-Key'))->toBe(['k']);
        expect($request->header('X-Pinecone-Api-Version'))->toBe(['2026-07']);
        expect(json_decode($request->body(), true))->toBe(['namespace' => 'books', 'vectors' => [
            ['id' => '1', 'values' => [4, 1], 'metadata' => ['title' => 'Dune', 'year' => 1965]],
            ['id' => '2', 'values' => [10, 1], 'metadata' => ['title' => 'Foundation', 'tags' => ['a', 'b']]],
        ]]);
    });

    it('deletes vectors by id', function () use ($engine) {
        Http::fake(['*' => Http::response('{}')]);

        $engine()->delete(['1', '2']);

        expect(requests()[0]->url())->toBe('https://books-abc.svc.pinecone.io/vectors/delete');
        expect(json_decode(requests()[0]->body(), true))->toBe(['ids' => ['1', '2']]);
    });

    it('throws on an HTTP error', function () use ($engine) {
        recorded([403, '']);

        expect(fn () => $engine()->delete(['1']))->toThrow(RuntimeException::class, 'pinecone: HTTP 403');
    });
});
