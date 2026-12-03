<?php

declare(strict_types=1);

// Makes a new SQLite file with the tables and the start rows of the conformance app.

use Illuminate\Contracts\Console\Kernel;
use Workbench\App\ConformanceApp;

$file = __DIR__.'/database/conformance.sqlite';
@unlink($file);
touch($file);

/** @var \Illuminate\Foundation\Application $app */
$app = require __DIR__.'/bootstrap.php';
$app->make(Kernel::class)->call('migrate', ['--force' => true]);
ConformanceApp::reset();
