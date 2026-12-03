<?php

declare(strict_types=1);

namespace Scribe\Laravel\Console;

use Illuminate\Console\Command;
use Scribe\Laravel\Scribe;

/** `php artisan scribe:reindex [index]`: sends all records of one indexer, or of each indexer, again. */
final class ReindexCommand extends Command
{
    protected $signature = 'scribe:reindex {index? : The name of the indexer. All indexers when you leave it out.}';

    protected $description = 'Send all records of the Scribe indexers to their search engines again';

    public function handle(Scribe $scribe): int
    {
        $name = $this->argument('index');
        $indexers = $name === null ? $scribe->indexers() : array_filter([$name => $scribe->indexers()[$name] ?? null]);
        if ($indexers === []) {
            $this->error("Scribe has no indexer {$name}.");

            return self::FAILURE;
        }
        foreach ($indexers as $index => $indexer) {
            $this->info("{$index}: ".$indexer->reindex().' records');
        }

        return self::SUCCESS;
    }
}
