#!/bin/sh
# Starts the conformance app on port 4104 (packages/conformance/servers.d/laravel.json), or on
# PORT with SCRIBE_LARAVEL_DB=pgsql (laravel-postgres.json).
set -eu
cd "$(dirname "$0")/.."
php workbench/migrate.php
exec php -S 127.0.0.1:"${PORT:-4104}" workbench/public/index.php
