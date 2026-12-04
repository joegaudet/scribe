#!/bin/sh
# The PHP gate: the Pest tests of the Laravel package. `pnpm test:php` and `pnpm gate` run this
# file. It needs PHP 8.2+ and Composer 2.7+, and `composer install` in the package first.
set -eu
root="$(cd "$(dirname "$0")/.." && pwd)"
echo "== php/scribe-laravel"
(cd "$root/php/scribe-laravel" && vendor/bin/pest)
