<?php

declare(strict_types=1);

namespace Workbench\App;

use Illuminate\Queue\WorkerOptions;
use Illuminate\Support\Facades\DB;

/** The test-only parts of the conformance app (docs/protocol.md). They do not ship. */
final class ConformanceApp
{
    public const START = [
        ['id' => 1, 'title' => 'Alpha', 'body' => 'one', 'version' => 1],
        ['id' => 2, 'title' => 'Beta', 'body' => 'two', 'version' => 1],
        ['id' => 3, 'title' => 'Gamma', 'body' => 'three', 'version' => 1],
    ];

    /** Puts the store and the log back to the start rows. */
    public static function reset(): void
    {
        foreach (['scribe_changes', 'scribe_commands', 'scribe_runs', 'jobs', 'notes'] as $table) {
            DB::table($table)->delete();
        }
        DB::table('notes')->insert(self::START);
        if (DB::getDriverName() === 'pgsql') {
            // The ids above do not move the sequence, so the next note would get id 1.
            DB::statement("SELECT setval(pg_get_serial_sequence('notes', 'id'), (SELECT max(id) FROM notes))");
            self::loadBooks(null, 'books');
        }
    }

    /** The books data set of the conformance suite: `schema` and `books`. */
    public static function books(): array
    {
        static $books = null;

        return $books ??= json_decode((string) file_get_contents(__DIR__.'/../../../../packages/conformance/fixtures/books.json'), true, flags: JSON_THROW_ON_ERROR);
    }

    /** Makes the books table again on a Postgres connection, with pgvector, as the Node app does. */
    public static function loadBooks(?string $connection, string $table): void
    {
        $db = DB::connection($connection);
        $db->statement('CREATE EXTENSION IF NOT EXISTS vector');
        $db->statement('CREATE EXTENSION IF NOT EXISTS pg_trgm');
        $db->statement("DROP TABLE IF EXISTS {$table}");
        $db->statement("CREATE TABLE {$table} (id text PRIMARY KEY, title text NOT NULL, author text NOT NULL, genre text NOT NULL,
            year integer NOT NULL, pages integer NOT NULL, owner text, embedding vector(64))");
        $db->table($table)->insert(array_map(
            fn (array $b) => [...array_intersect_key($b, array_flip(['id', 'title', 'author', 'genre', 'year', 'pages'])), 'embedding' => json_encode($b['embedding'])],
            self::books()['books'],
        ));
    }

    /**
     * Works one job of the queue, as a queue worker does between two polls. The conformance app
     * does this before each `GET /command-runs/{id}`, so the job steps are the same on each run.
     */
    public static function workOneJob(): void
    {
        app('queue.worker')->runNextJob('database', 'default', new WorkerOptions(sleep: 0, maxTries: 1));
    }
}
