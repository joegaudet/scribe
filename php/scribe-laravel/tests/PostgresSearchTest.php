<?php

declare(strict_types=1);

// The search SQL on a real Postgres with pgvector and pg_trgm. These tests exist only when
// SCRIBE_LARAVEL_PG_URL is set, so the default run needs no Postgres. The log stays on SQLite;
// the index `books` uses the connection `pgsql` and the table `books_pest`.

use Illuminate\Support\Facades\DB;
use Scribe\Laravel\Facades\Scribe;
use Scribe\Laravel\Search\SearchIndex;
use Workbench\App\ConformanceApp;

if (getenv('SCRIBE_LARAVEL_PG_URL') !== false) {
    function pgBooks(string $strategy = 'hybrid', ?Closure $filter = null): void
    {
        static $loaded = false;
        if (! $loaded) {
            ConformanceApp::loadBooks('pgsql', 'books_pest');
            $loaded = true;
        }
        Scribe::searchIndex('books', new SearchIndex(
            table: 'books_pest', searchable: ['title', 'author'], facets: ['genre', 'author', 'owner'], sortable: ['year', 'pages'],
            strategy: $strategy, vector: 'embedding', connection: 'pgsql', filter: $filter,
        ));
    }

    /** The attributes of the first result of one search of `books`. */
    function pgSearch(array $query, string $user = 'ada'): array
    {
        $response = test()->postJson('/scribe/search-results', ['data' => [['type' => 'searches', 'attributes' => ['index' => 'books', 'query' => $query]]]], api(['X-Test-User' => $user]));
        $response->assertStatus(200);

        return $response->json('data.0.attributes');
    }

    /** The vector of a book of the fixture. */
    function embedding(string $id): array
    {
        return collect(ConformanceApp::books()['books'])->firstWhere('id', $id)['embedding'];
    }

    $ids = fn (array $result) => array_column($result['hits'], 'id');

    beforeEach(fn () => pgBooks());

    it('finds a book by its exact title, first, with its document', function () {
        $result = pgSearch(['q' => 'Neuromancer']);

        expect($result['hits'][0]['id'])->toBe('3');
        expect($result['hits'][0]['document'])->toMatchArray(['id' => '3', 'title' => 'Neuromancer', 'year' => 1984]);
        expect($result['hits'][0]['document'])->not->toHaveKey('embedding');
        expect($result)->toMatchArray(['page' => 1, 'perPage' => 20, 'totalExact' => true]);
    });

    it('matches a prefix and a typo, and no typo when typo tolerance is off', function () use ($ids) {
        expect($ids(pgSearch(['q' => 'Founda'])))->toContain('2');
        expect($ids(pgSearch(['q' => 'Frankenstain'])))->toContain('7');
        expect($ids(pgSearch(['q' => 'Frankenstain', 'typo' => false])))->not->toContain('7');
        expect(pgSearch(['q' => 'xylophonequartz'])['total'])->toBe(0);
    });

    it('counts facets over the filtered set and sorts with pages', function () use ($ids) {
        $books = collect(ConformanceApp::books()['books']);
        $result = pgSearch(['q' => '', 'facets' => ['genre'], 'filter' => ['field' => 'year', 'op' => 'lt', 'value' => 1900], 'perPage' => 1]);
        $counts = $books->where('year', '<', 1900)->countBy('genre')->all();

        expect(collect($result['facets']['genre'])->pluck('count', 'value')->all())->toEqual($counts);

        $page = pgSearch(['q' => '', 'sort' => [['field' => 'year', 'direction' => 'asc']], 'page' => 2, 'perPage' => 5]);
        expect($ids($page))->toBe($books->sortBy('year')->pluck('id')->slice(5, 5)->values()->all());
        expect($page['total'])->toBe($books->count());
    });

    it('highlights the matched words as parts of the whole text', function () {
        $hit = collect(pgSearch(['q' => 'Earthsea', 'highlight' => ['title']])['hits'])->firstWhere('id', '19');

        expect($hit['highlights']['title'])->toBe([['text' => 'A Wizard of ', 'match' => false], ['text' => 'Earthsea', 'match' => true]]);
    });

    it('gives empty highlights and facets as JSON objects', function () {
        $response = test()->postJson('/scribe/search-results', ['data' => [['type' => 'searches', 'attributes' => ['index' => 'books', 'query' => ['q' => '', 'perPage' => 1]]]]], api());

        expect($response->getContent())->toContain('"highlights":{}')->toContain('"facets":{}');
    });

    it('finds the nearest book to a vector, with a filter', function () use ($ids) {
        expect(pgSearch(['q' => '', 'semantic' => ['vector' => embedding('3')]])['hits'][0]['id'])->toBe('3');

        $result = pgSearch(['q' => '', 'semantic' => ['vector' => embedding('19')], 'filter' => ['field' => 'genre', 'op' => 'eq', 'value' => 'fantasy'], 'perPage' => 3]);
        expect($result['hits'][0]['id'])->toBe('19');
        expect(collect($result['hits'])->pluck('document.genre')->unique()->all())->toBe(['fantasy']);
    });

    it('mixes words and a vector, and counts the whole filtered set', function () {
        $result = pgSearch(['q' => 'Dune', 'semantic' => ['vector' => embedding('1')], 'facets' => ['genre'], 'perPage' => 2, 'page' => 2]);

        expect($result['total'])->toBe(count(ConformanceApp::books()['books']));
        expect(array_sum(array_column($result['facets']['genre'], 'count')))->toBe($result['total']);
        expect(pgSearch(['q' => 'Dune', 'semantic' => ['vector' => embedding('1')]])['hits'][0]['id'])->toBe('1');
    });

    it('runs the fts and vector strategies alone', function () {
        pgBooks('fts');
        expect(pgSearch(['q' => 'Hobbit'])['hits'][0]['id'])->toBe('18');

        pgBooks('vector');
        expect(pgSearch(['q' => '', 'semantic' => ['vector' => embedding('24')]])['hits'][0]['id'])->toBe('24');
    });

    it('limits each user to the rows of the policy filter', function () use ($ids) {
        pgBooks(filter: fn ($user) => ['field' => 'owner', 'op' => 'eq', 'value' => $user->getAuthIdentifier()]);
        DB::connection('pgsql')->table('books_pest')->update(['owner' => null]);
        DB::connection('pgsql')->table('books_pest')->whereIn('id', ['1', '2'])->update(['owner' => 'ada']);
        DB::connection('pgsql')->table('books_pest')->where('id', '3')->update(['owner' => 'bob']);

        expect($ids(pgSearch(['q' => '', 'sort' => [['field' => 'year', 'direction' => 'asc']]])))->toEqualCanonicalizing(['1', '2']);
        expect($ids(pgSearch(['q' => '', 'filter' => ['field' => 'genre', 'op' => 'neq', 'value' => 'x']], 'bob')))->toBe(['3']);
    });

    it('adds a stored tsvector column, and searches with it', function () {
        DB::connection('pgsql')->unprepared(SearchIndex::tsvectorColumnSql('books_pest', ['title', 'author']));
        Scribe::searchIndex('books', new SearchIndex(table: 'books_pest', searchable: ['title', 'author'], tsvector: 'search', connection: 'pgsql'));

        $result = pgSearch(['q' => 'Neuromancer']);
        expect($result['hits'][0]['id'])->toBe('3');
        expect($result['hits'][0]['document'])->not->toHaveKey('search');
        DB::connection('pgsql')->statement('ALTER TABLE books_pest DROP COLUMN search');
    });
}
