<?php

declare(strict_types=1);

// The indexer core: the document mapper, the batches, the model observer, the reindex task with
// its progress (the job hook) and the Artisan command. A memory engine keeps the calls.

use Illuminate\Support\Facades\DB;
use Scribe\Laravel\Facades\Scribe;
use Scribe\Laravel\Indexing\Engine;
use Scribe\Laravel\Indexing\Indexer;
use Workbench\App\Note;

function memoryEngine(): Engine
{
    return new class implements Engine
    {
        /** @var list<string> */
        public array $calls = [];

        public function upsert(array $documents): void
        {
            $this->calls[] = 'upsert '.implode(',', array_column($documents, 'id'));
        }

        public function delete(array $ids): void
        {
            $this->calls[] = 'delete '.implode(',', $ids);
        }
    };
}

function noteIndexer(Engine $engine, int $batchSize = 2): Indexer
{
    return new Indexer(Note::class, $engine, fn (Note $note) => ['id' => (string) $note->id, 'title' => $note->title], $batchSize);
}

it('maps records to documents and sends them in batches', function () {
    $engine = memoryEngine();
    $indexer = noteIndexer($engine);

    $indexer->upsert(Note::query()->orderBy('id')->get());
    $indexer->delete(['1', '2', '3']);

    expect($engine->calls)->toBe(['upsert 1,2', 'upsert 3', 'delete 1,2', 'delete 3']);
});

it('sends the mapped document, without the fields that the map leaves out', function () {
    $engine = new class implements Engine
    {
        public array $documents = [];

        public function upsert(array $documents): void
        {
            $this->documents = [...$this->documents, ...$documents];
        }

        public function delete(array $ids): void {}
    };

    noteIndexer($engine)->upsert([Note::query()->find(1)]);

    expect($engine->documents)->toBe([['id' => '1', 'title' => 'Alpha']]);
});

it('reindexes all records and gives the progress to the job hook', function () {
    DB::table('notes')->insert([['id' => 4, 'title' => 'D', 'body' => '', 'version' => 1], ['id' => 5, 'title' => 'E', 'body' => '', 'version' => 1]]);
    $engine = memoryEngine();
    $progress = [];

    $count = noteIndexer($engine)->reindex(function (float $p) use (&$progress) {
        $progress[] = $p;
    });

    expect($count)->toBe(5);
    expect($progress)->toBe([0.4, 0.8, 1.0]);
    expect($engine->calls)->toBe(['upsert 1,2', 'upsert 3,4', 'upsert 5']);
});

it('gives the progress 1 for an empty table', function () {
    DB::table('notes')->delete();
    $progress = [];

    expect(noteIndexer(memoryEngine())->reindex(function (float $p) use (&$progress) {
        $progress[] = $p;
    }))->toBe(0);
    expect($progress)->toBe([1.0]);
});

it('keeps the index up to date with a model observer, after the commit', function () {
    $engine = memoryEngine();
    Scribe::indexer('notes', noteIndexer($engine));

    $note = Note::query()->create(['title' => 'New', 'body' => '', 'version' => 1]);
    $note->update(['title' => 'Newer']);
    DB::transaction(function () use ($engine) {
        Note::query()->find(1)->delete();
        expect($engine->calls)->toHaveCount(2);
    });

    expect($engine->calls)->toBe(["upsert {$note->id}", "upsert {$note->id}", 'delete 1']);
});

it('reindexes one index or all indexes with the Artisan command', function () {
    $notes = memoryEngine();
    $other = memoryEngine();
    Scribe::indexer('notes', noteIndexer($notes, 100));
    Scribe::indexer('other', noteIndexer($other, 100));

    $this->artisan('scribe:reindex', ['index' => 'notes'])->expectsOutputToContain('notes: 3 records')->assertSuccessful();
    expect([$notes->calls, $other->calls])->toBe([['upsert 1,2,3'], []]);

    $this->artisan('scribe:reindex')->assertSuccessful();
    expect([$notes->calls, $other->calls])->toBe([['upsert 1,2,3', 'upsert 1,2,3'], ['upsert 1,2,3']]);

    $this->artisan('scribe:reindex', ['index' => 'nope'])->assertFailed();
});

it('updates the index when an undo writes the record back', function () {
    $engine = new class implements Engine
    {
        public array $titles = [];

        public function upsert(array $documents): void
        {
            $this->titles = [...$this->titles, ...array_column($documents, 'title')];
        }

        public function delete(array $ids): void {}
    };
    Scribe::indexer('notes', noteIndexer($engine));

    $group = '00000000-0000-4000-8000-000000000009';
    $this->postJson('/scribe/command-runs', runBody('note.rename', ['title' => 'Alpha 2'], ['note' => '1']), api(['X-Command-Group' => $group]))->assertStatus(201);
    $this->postJson('/scribe/undos', ['data' => ['type' => 'undos', 'attributes' => ['entry' => $group]]], api())->assertSuccessful();

    expect($engine->titles)->toBe(['Alpha 2', 'Alpha']);
});
