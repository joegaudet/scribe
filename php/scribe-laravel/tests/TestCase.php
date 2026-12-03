<?php

declare(strict_types=1);

namespace Scribe\Laravel\Tests;

use Orchestra\Testbench\TestCase as Base;
use Scribe\Laravel\ScribeServiceProvider;
use Workbench\App\ConformanceApp;
use Workbench\App\ConformanceServiceProvider;

/** Each test runs the conformance app of the workbench on an in-memory SQLite database. */
abstract class TestCase extends Base
{
    protected function getPackageProviders($app): array
    {
        return [ScribeServiceProvider::class, ConformanceServiceProvider::class];
    }

    protected function defineEnvironment($app): void
    {
        $app['config']->set('database.default', 'testing');
        $app['config']->set('database.connections.testing', ['driver' => 'sqlite', 'database' => ':memory:', 'foreign_key_constraints' => true]);
        // The search tests on Postgres use this connection. They exist only when the URL is set.
        if (($url = getenv('SCRIBE_LARAVEL_PG_URL')) !== false) {
            $app['config']->set('database.connections.pgsql', ['driver' => 'pgsql', 'url' => $url, 'charset' => 'utf8', 'prefix' => '', 'search_path' => 'public', 'sslmode' => 'prefer']);
        }
    }

    protected function setUp(): void
    {
        parent::setUp();
        ConformanceApp::reset();
    }
}
