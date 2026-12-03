<?php

declare(strict_types=1);

// The engines of the indexers on recorded answers (tests/fixtures/indexers, the same files as the
// Node server). No network: `Http::fake()` gives each answer and keeps each request.

use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Scribe\Laravel\Indexing\MeilisearchEngine;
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
