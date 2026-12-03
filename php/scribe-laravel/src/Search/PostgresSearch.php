<?php

declare(strict_types=1);

// Postgres search for `POST /search-results` (ADR 0003). This is a copy of the reference SQL of
// the Node server (`packages/server/src/search/postgres.ts`), with these changes (ADR 0081):
// named placeholders (`:p1`), a statement builds each part again when it uses the part two
// times, and `in` gives `IN (:p1, :p2)`, because PDO cannot bind a list.
//
// - Full text search: https://www.postgresql.org/docs/current/textsearch-controls.html
// - ts_headline: https://www.postgresql.org/docs/current/textsearch-controls.html#TEXTSEARCH-HEADLINE
// - pg_trgm word_similarity: https://www.postgresql.org/docs/current/pgtrgm.html
// - pgvector distance operators: https://github.com/pgvector/pgvector#querying
// - Reciprocal rank fusion: https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf

namespace Scribe\Laravel\Search;

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Scribe\Laravel\ScribeException;

/** One search of one index: it builds the SQL, and `run()` gives the search result. */
final class PostgresSearch
{
    private const FEATURES = [
        'fts' => ['text'],
        'vector' => ['vector'],
        'hybrid' => ['text', 'vector', 'hybrid'],
    ];

    /** pg_trgm `word_similarity` from this value is a typo match. It is the pg_trgm default. */
    private const TYPO_SIMILARITY = 0.6;

    /** The RRF constant k of Cormack et al. */
    private const RRF_K = 60;

    /** The depth of each ranked list that RRF mixes. */
    private const RRF_DEPTH = 200;

    // Markers for ts_headline. They cannot be in a document: they are control characters.
    private const START = "\u{2}";

    private const STOP = "\u{3}";

    /** @var list<string> */
    private array $terms;

    /** @var list<string> */
    private array $fields;

    private ?array $vector;

    private int $page;

    private int $perPage;

    public function __construct(private readonly SearchIndex $index, private readonly array $query)
    {
        $supported = self::FEATURES[$index->strategy];
        $this->vector = $query['semantic']['vector'] ?? null;
        preg_match_all('/[\p{L}\p{N}]+/u', mb_strtolower((string) ($query['q'] ?? '')), $words);
        $this->terms = $words[0];
        if ($this->terms !== [] && ! in_array('text', $supported, true)) {
            throw self::unsupported('text');
        }
        if ($this->vector !== null && ! in_array('vector', $supported, true)) {
            throw self::unsupported('vector');
        }
        if ($this->vector !== null && $this->terms !== [] && ! in_array('hybrid', $supported, true)) {
            throw self::unsupported('hybrid');
        }
        if ($this->vector !== null && $index->vector === null) {
            throw ScribeException::make(422, 'unsupported', 'The index has no vector column');
        }
        $this->fields = array_values(array_intersect($query['fields'] ?? $index->searchable, $index->searchable));
        $this->page = $query['page'] ?? 1;
        $this->perPage = $query['perPage'] ?? 20;
    }

    /** @return array{0: string, 1: array<string, mixed>} The SQL and the bindings of the hits of the page. */
    public function hits(): array
    {
        $params = new Params;
        $conditions = $this->conditions($params);
        $keyword = $this->keyword($params);
        $headlines = '';
        foreach ($keyword === null ? [] : $this->highlight() as $field) {
            $options = $params->p('StartSel='.self::START.', StopSel='.self::STOP.', HighlightAll=true');
            $headlines .= ", ts_headline({$this->config()}, coalesce(t.".self::ident($field)."::text, ''), {$keyword['tsquery']()}, {$options}) AS ".self::ident("_h_{$field}");
        }
        $from = $this->from();
        $doc = $this->doc();
        $limit = "LIMIT {$params->p($this->perPage)} OFFSET {$params->p(($this->page - 1) * $this->perPage)}";

        if ($this->vector !== null && $keyword !== null) {
            // Hybrid: reciprocal rank fusion of the keyword list and the vector list (ADR 0003).
            $ratio = $this->query['semantic']['ratio'] ?? 0.5;
            $kwFilter = $conditions === [] ? '' : 'AND '.implode(' AND ', $conditions);
            $vecWhere = self::where($this->conditions($params));
            $sort = $this->sort();
            $sql = "WITH kw AS (
        SELECT t.id, row_number() OVER (ORDER BY {$keyword['score']()} DESC, t.id) AS r
          FROM {$from} WHERE {$keyword['match']} {$kwFilter}
          ORDER BY r LIMIT ".self::RRF_DEPTH."
      ), vec AS (
        SELECT t.id, row_number() OVER (ORDER BY {$this->distance($params)}, t.id) AS r
          FROM {$from} {$vecWhere}
          ORDER BY r LIMIT ".self::RRF_DEPTH."
      ), fused AS (
        SELECT id, sum(w / (".self::RRF_K." + r)) AS score FROM (
          SELECT id, r, CAST({$params->p(1 - $ratio)} AS float8) AS w FROM kw
          UNION ALL SELECT id, r, CAST({$params->p($ratio)} AS float8) AS w FROM vec
        ) u GROUP BY id
      )
      SELECT {$doc} AS doc, f.score AS score, count(*) OVER () AS total{$headlines}
        FROM fused f JOIN {$from} ON t.id = f.id
       ORDER BY ".($sort ?? 'f.score DESC, t.id')."
       {$limit}";

            return [$sql, $params->values];
        }

        // A score is in the SELECT and in the ORDER BY, so each place gets its own bindings.
        $score = null;
        if ($keyword !== null) {
            $conditions[] = $keyword['match'];
            $score = $keyword['score'];
        } elseif ($this->vector !== null) {
            $score = fn () => "(1 - ({$this->distance($params)}))";
        }
        $order = $this->sort() ?? ($score === null ? 't.id' : "{$score()} DESC, t.id");
        $sql = 'SELECT '.$doc.' AS doc, '.($score === null ? 'NULL::float8' : $score())." AS score{$headlines}
             FROM {$from} ".self::where($conditions)."
            ORDER BY {$order}
            {$limit}";

        return [$sql, $params->values];
    }

    /** @return array{0: string, 1: array<string, mixed>} The count of the matched set. */
    public function count(): array
    {
        $params = new Params;

        return ["SELECT count(*) AS n FROM {$this->from()} ".self::where($this->matched($params)), $params->values];
    }

    /** @return array{0: string, 1: array<string, mixed>} The counts of the values of one facet over the matched set. */
    public function facet(string $facet): array
    {
        $params = new Params;

        return ['SELECT t.'.self::ident($facet)."::text AS value, count(*) AS count FROM {$this->from()} ".self::where($this->matched($params)).'
        GROUP BY 1 ORDER BY 2 DESC, 1', $params->values];
    }

    /** Runs the search. The result is the `attributes` of a `search-results` resource. */
    public function run(): array
    {
        $started = hrtime(true);
        $db = DB::connection($this->index->connection);
        try {
            [$sql, $bindings] = $this->hits();
            $rows = $db->select($sql, $bindings);
            if ($this->vector !== null && $this->terms !== []) {
                // A hybrid query counts its fused list. A page after the last one has no rows to count.
                $total = $rows !== [] ? (int) $rows[0]->total : ($this->page === 1 ? 0 : (new self($this->index, ['facets' => [], 'page' => 1, 'perPage' => 1] + $this->query))->run()['total']);
            } else {
                [$sql, $bindings] = $this->count();
                $total = (int) $db->selectOne($sql, $bindings)->n;
            }
            $facets = [];
            foreach ($this->query['facets'] ?? [] as $facet) {
                [$sql, $bindings] = $this->facet($facet);
                foreach ($db->select($sql, $bindings) as $row) {
                    if ($row->value !== null) {
                        $facets[$facet][] = ['value' => (string) $row->value, 'count' => (int) $row->count];
                    }
                }
                $facets[$facet] ??= [];
            }
        } catch (QueryException $caught) {
            report($caught);
            throw ScribeException::make(422, 'invalid-arguments', 'The database refused the search query');
        }

        return [
            'hits' => array_map(fn (object $row) => $this->hit($row), $rows),
            'total' => $total,
            'totalExact' => true,
            'page' => $this->page,
            'perPage' => $this->perPage,
            'facets' => (object) $facets,
            'tookMs' => intdiv(hrtime(true) - $started, 1_000_000),
        ];
    }

    private function hit(object $row): array
    {
        $document = json_decode($row->doc, true);
        $document['id'] = (string) $document['id'];
        $highlights = [];
        if ($this->terms !== []) {
            foreach ($this->highlight() as $field) {
                $highlights[$field] = self::parts((string) ($row->{"_h_{$field}"} ?? ''));
            }
        }

        return [
            'id' => $document['id'],
            'document' => $document,
            'score' => $row->score === null ? null : (float) $row->score,
            'highlights' => (object) $highlights,
        ];
    }

    /** The filter and the keyword match. A hybrid query ranks the whole filtered set, so it has no keyword match here. */
    private function matched(Params $params): array
    {
        $conditions = $this->conditions($params);
        $keyword = $this->vector === null ? $this->keyword($params) : null;
        if ($keyword !== null) {
            $conditions[] = $keyword['match'];
        }

        return $conditions;
    }

    /** @return list<string> */
    private function conditions(Params $params): array
    {
        $filter = $this->query['filter'] ?? null;

        return $filter === null ? [] : [$this->filterSql($filter, $params)];
    }

    /** The SQL of a filter. Each value is a binding. Each field must be a field of the index. */
    private function filterSql(array $filter, Params $params): string
    {
        foreach (['and' => ['AND', 'true'], 'or' => ['OR', 'false']] as $key => [$join, $empty]) {
            if (array_key_exists($key, $filter)) {
                $parts = array_map(fn (array $f) => $this->filterSql($f, $params), $filter[$key]);

                return '('.($parts === [] ? $empty : implode(" {$join} ", $parts)).')';
            }
        }
        if (array_key_exists('not', $filter)) {
            return "(NOT {$this->filterSql($filter['not'], $params)})";
        }
        $field = (string) ($filter['field'] ?? '');
        if (! in_array($field, $this->index->fields(), true)) {
            throw ScribeException::make(422, 'invalid-arguments', "The index has no field {$field}");
        }
        $column = 't.'.self::ident($field);
        $value = $filter['value'] ?? null;
        $list = fn () => implode(', ', array_map(fn ($v) => $params->p($v), (array) $value));

        return match ($filter['op'] ?? null) {
            'eq' => "{$column} = {$params->p($value)}",
            'neq' => "{$column} IS DISTINCT FROM {$params->p($value)}",
            'in' => $value === [] ? 'false' : "{$column} IN ({$list()})",
            'nin' => $value === [] ? 'true' : "NOT ({$column} IN ({$list()}))",
            'lt' => "{$column} < {$params->p($value)}",
            'lte' => "{$column} <= {$params->p($value)}",
            'gt' => "{$column} > {$params->p($value)}",
            'gte' => "{$column} >= {$params->p($value)}",
            default => throw ScribeException::make(422, 'invalid-arguments', 'The filter has no known operator'),
        };
    }

    /**
     * `fts`: each word must match. A word matches the weighted tsvector of the searchable fields
     * (the last word as a prefix, because the user is still typing). With typos on, a word of four
     * or more letters also matches by pg_trgm `word_similarity`. The score and the tsquery are
     * closures, so that each use adds its own bindings.
     *
     * @return array{match: string, score: \Closure(): string, tsquery: \Closure(): string}|null
     */
    private function keyword(Params $params): ?array
    {
        if ($this->terms === []) {
            return null;
        }
        $config = $this->config();
        $stored = $this->index->tsvector !== null && $this->fields === $this->index->searchable;
        $weights = ['A', 'B', 'C', 'D'];
        $vector = $stored ? 't.'.self::ident($this->index->tsvector) : implode(' || ', array_map(
            fn (string $f, int $i) => "setweight(to_tsvector({$config}, coalesce(t.".self::ident($f)."::text, '')), '".$weights[min($i, 3)]."')",
            $this->fields, array_keys($this->fields),
        ));
        $text = "concat_ws(' ', ".implode(', ', array_map(fn (string $f) => 't.'.self::ident($f).'::text', $this->fields)).')';
        $typo = $this->query['typo'] ?? true;
        $last = count($this->terms) - 1;
        $match = [];
        foreach ($this->terms as $i => $term) {
            $exact = "({$vector}) @@ to_tsquery({$config}, {$params->p($i === $last ? "{$term}:*" : $term)})";
            $match[] = ! $typo || mb_strlen($term) <= 3
                ? "({$exact})"
                : "({$exact} OR word_similarity({$params->p($term)}, {$text}) >= ".self::TYPO_SIMILARITY.')';
        }
        $prefixed = implode(' & ', array_map(fn (string $t, int $i) => $i === $last ? "{$t}:*" : $t, $this->terms, array_keys($this->terms)));
        $tsquery = fn () => "to_tsquery({$config}, {$params->p($prefixed)})";

        return [
            'match' => implode(' AND ', $match),
            // ts_rank_cd ranks the exact words. word_similarity orders the typo matches after them.
            'score' => fn () => "(ts_rank_cd({$vector}, {$tsquery()}) + 0.01 * word_similarity({$params->p(implode(' ', $this->terms))}, {$text}))",
            'tsquery' => $tsquery,
        ];
    }

    private function distance(Params $params): string
    {
        return 't.'.self::ident((string) $this->index->vector).' <=> CAST('.$params->p(json_encode($this->vector)).' AS vector)';
    }

    /** The ORDER BY of the sort fields, or null for the order of the score. */
    private function sort(): ?string
    {
        $sort = $this->query['sort'] ?? [];
        if ($sort === []) {
            return null;
        }
        $parts = array_map(fn (array $s) => 't.'.self::ident($s['field']).(($s['direction'] ?? 'asc') === 'desc' ? ' DESC' : ' ASC'), $sort);

        return implode(', ', [...$parts, 't.id']);
    }

    /** @return list<string> */
    private function highlight(): array
    {
        $highlight = $this->query['highlight'] ?? $this->fields;

        return $highlight === false ? [] : $highlight;
    }

    /** The configuration is a literal: `SearchIndex` accepts only a plain identifier. */
    private function config(): string
    {
        return "'{$this->index->language}'::regconfig";
    }

    private function from(): string
    {
        return implode('.', array_map(self::ident(...), explode('.', $this->index->table))).' t';
    }

    /** The document leaves out the vector (it is large) and the stored tsvector. */
    private function doc(): string
    {
        $hidden = array_filter([$this->index->vector, $this->index->tsvector]);

        return 'to_jsonb(t)'.implode('', array_map(fn (string $name) => " - '{$name}'", $hidden));
    }

    /** Splits the text of ts_headline into parts at the markers. */
    private static function parts(string $text): array
    {
        $result = [];
        foreach (explode(self::START, $text) as $n => $piece) {
            [$matched, $rest] = $n === 0 ? ['', $piece] : array_pad(explode(self::STOP, $piece, 2), 2, '');
            if ($matched !== '') {
                $result[] = ['text' => $matched, 'match' => true];
            }
            if ($rest !== '') {
                $result[] = ['text' => $rest, 'match' => false];
            }
        }

        return $result;
    }

    private static function where(array $conditions): string
    {
        return $conditions === [] ? '' : 'WHERE '.implode(' AND ', $conditions);
    }

    /** Quotes an identifier. The names come from the index config, not from the client. */
    private static function ident(string $name): string
    {
        return '"'.str_replace('"', '""', $name).'"';
    }

    private static function unsupported(string $feature): ScribeException
    {
        return ScribeException::make(422, 'unsupported', "The index cannot do the search feature {$feature}");
    }
}
