<?php

declare(strict_types=1);

// Makes the tables and the start rows of the conformance app: a new SQLite file, or all tables
// again on Postgres (SCRIBE_LARAVEL_DB=pgsql).

use Illuminate\Contracts\Console\Kernel;
use Workbench\App\ConformanceApp;

$postgres = getenv('SCRIBE_LARAVEL_DB') === 'pgsql';
if (! $postgres) {
    $file = __DIR__.'/database/conformance.sqlite';
    @unlink($file);
    touch($file);
}

/** @var \Illuminate\Foundation\Application $app */
$app = require __DIR__.'/bootstrap.php';
$app->make(Kernel::class)->call($postgres ? 'migrate:fresh' : 'migrate', ['--force' => true]);
ConformanceApp::reset();
