<?php

declare(strict_types=1);

namespace Scribe\Laravel\Search;

use Closure;
use Illuminate\Support\Facades\Gate;
use InvalidArgumentException;

/**
 * One index of `POST /search-results`: a Postgres table, its fields, its SQL strategy (ADR 0003)
 * and its policy hooks (ADR 0012). Register it with `Scribe::searchIndex('books', $index)`.
 */
final class SearchIndex
{
    public const STRATEGIES = ['fts', 'vector', 'hybrid'];

    private const PLAIN = '/^[a-z_][a-z0-9_]*$/';

    /**
     * @param  string  $table  The table or view, for example `books` or `public.books`. It has a column `id`.
     * @param  list<string>  $searchable  The text fields, the most important first (weights A, B, C, D).
     * @param  list<string>  $facets  The fields with facet counts.
     * @param  list<string>  $sortable  The fields that a query can sort by.
     * @param  string  $strategy  `fts`, `vector` or `hybrid` (the `fts` words and the vector, mixed with RRF).
     * @param  string|null  $vector  The pgvector column, for `vector` and `hybrid`.
     * @param  string  $language  The text search configuration. `simple` does no stemming.
     * @param  string|null  $tsvector  A stored tsvector column of all the searchable fields (`tsvectorColumnSql()`).
     * @param  string|null  $connection  The database connection. Null is the default connection.
     * @param  (Closure(mixed): bool)|null  $allowed  The closure policy hook: false gives 403.
     * @param  string|null  $ability  A Gate ability, with the index name as its argument: a refusal gives 403.
     * @param  (Closure(mixed): ?array)|null  $filter  The filter of a user. Scribe joins it to the query filter with `and`.
     */
    public function __construct(
        public readonly string $table,
        public readonly array $searchable,
        public readonly array $facets = [],
        public readonly array $sortable = [],
        public readonly string $strategy = 'fts',
        public readonly ?string $vector = null,
        public readonly string $language = 'simple',
        public readonly ?string $tsvector = null,
        public readonly ?string $connection = null,
        public readonly ?Closure $allowed = null,
        public readonly ?string $ability = null,
        public readonly ?Closure $filter = null,
    ) {
        if (! in_array($strategy, self::STRATEGIES, true)) {
            throw new InvalidArgumentException("Scribe has no search strategy {$strategy}.");
        }
        // The SQL quotes each name, and it puts the language in as a literal, so each must be plain.
        $names = [...explode('.', $table), ...$searchable, ...$facets, ...$sortable, $vector ?? 'id', $tsvector ?? 'id', $language];
        foreach ($names as $name) {
            if (! preg_match(self::PLAIN, $name)) {
                throw new InvalidArgumentException("The search index name {$name} is not a plain lower-case identifier.");
            }
        }
    }

    /** The fields that a filter can use: `id`, the searchable fields, the facets and the sortable fields. */
    public function fields(): array
    {
        return array_values(array_unique(['id', ...$this->searchable, ...$this->facets, ...$this->sortable]));
    }

    /** True when the Gate ability and the closure hook allow the user. */
    public function allows(mixed $user, string $name): bool
    {
        if ($this->ability !== null && ! Gate::forUser($user)->allows($this->ability, [$name])) {
            return false;
        }

        return $this->allowed === null || ($this->allowed)($user);
    }

    /** The query filter, joined with the policy filter of the user. The client cannot remove it. */
    public function scope(mixed $user, ?array $filter): ?array
    {
        $policy = $this->filter === null ? null : ($this->filter)($user);
        if ($policy === null) {
            return $filter;
        }

        return $filter === null ? $policy : ['and' => [$policy, $filter]];
    }

    /**
     * The Postgres indexer (ADR 0020): SQL that adds a stored tsvector column of the searchable
     * fields, and a GIN index on it. Postgres updates a generated column on each write, also on
     * a bulk update, so no trigger is necessary. Run it in a migration with `DB::unprepared()`.
     *
     * @param  list<string>  $fields
     */
    public static function tsvectorColumnSql(string $table, array $fields, string $column = 'search', string $language = 'simple'): string
    {
        foreach ([...explode('.', $table), ...$fields, $column, $language] as $name) {
            if (! preg_match(self::PLAIN, $name)) {
                throw new InvalidArgumentException("tsvectorColumnSql: {$name} is not a plain lower-case identifier.");
            }
        }
        $weights = ['A', 'B', 'C', 'D'];
        $parts = [];
        foreach ($fields as $i => $field) {
            $parts[] = "setweight(to_tsvector('{$language}'::regconfig, coalesce(\"{$field}\"::text, '')), '".$weights[min($i, 3)]."')";
        }
        $quoted = '"'.str_replace('.', '"."', $table).'"';
        $bare = substr(strrchr(".{$table}", '.'), 1);

        return "ALTER TABLE {$quoted} ADD COLUMN IF NOT EXISTS \"{$column}\" tsvector\n"
            .'  GENERATED ALWAYS AS ('.implode(' || ', $parts).") STORED;\n"
            ."CREATE INDEX IF NOT EXISTS \"{$bare}_{$column}_idx\" ON {$quoted} USING gin (\"{$column}\");";
    }
}
