<?php

declare(strict_types=1);

// Makes the conformance app on a SQLite file. `serve.sh` and `public/index.php` use it.

use Orchestra\Testbench\Foundation\Application;
use Scribe\Laravel\ScribeServiceProvider;
use Workbench\App\ConformanceServiceProvider;

require __DIR__.'/../vendor/autoload.php';

// Set in code, not in the shell, so that each request of the PHP server gets the same values.
foreach (['DB_CONNECTION' => 'sqlite', 'DB_DATABASE' => __DIR__.'/database/conformance.sqlite', 'APP_DEBUG' => 'true'] as $name => $value) {
    putenv("{$name}={$value}");
    $_ENV[$name] = $_SERVER[$name] = $value;
}

return Application::create(options: [
    'load_environment_variables' => false,
    'extra' => ['providers' => [ScribeServiceProvider::class, ConformanceServiceProvider::class], 'dont-discover' => ['*']],
]);
