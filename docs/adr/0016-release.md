# 0016: Release

## Status

Proposed (plan, 2026-12-03).

## Decision

- npm packages, gems and wheels release through the `oss-release` skill and `release.sh`.
- `release.sh` has no Packagist support. M14 adds it: a `git subtree split` of
  `php/scribe-laravel` into `joegaudet/scribe-laravel`, a tag, and a Packagist update call.
- The `workbench` CLI learns wheels and the Laravel package.
- The user runs one command. Nobody merges, tags or publishes by hand.
