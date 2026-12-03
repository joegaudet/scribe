<?php

declare(strict_types=1);

// The same checks as the token cases of @scribe-ts/conformance (`search-endpoint.ts`).

function mint(string $provider, string $index = 'books', string $user = 'ada')
{
    return test()->postJson('/scribe/search-tokens', ['data' => ['type' => 'search-tokens', 'attributes' => ['provider' => $provider, 'index' => $index]]], api(['X-Test-User' => $user]));
}

function minted(string $provider, string $user = 'ada'): string
{
    $response = mint($provider, 'books', $user)->assertStatus(201)->assertJsonPath('data.type', 'search-tokens')->assertJsonPath('data.id', "{$provider}:books:{$user}");
    expect(strtotime($response->json('data.attributes.expiresAt')))->toBeGreaterThan(time());

    return $response->json('data.attributes.token');
}

it('mints a Typesense scoped key with the policy filter', function () {
    $decoded = base64_decode(minted('typesense'));
    $json = substr($decoded, 48);

    expect(substr($decoded, 44, 4))->toBe('conf');
    expect(substr($decoded, 0, 44))->toBe(base64_encode(hash_hmac('sha256', $json, 'conformance-typesense-key', true)));
    expect(json_decode($json, true)['filter_by'])->toBe('owner:=`ada`');
    expect(json_decode($json, true)['expires_at'])->toBeGreaterThan(time());
});

it('mints a Meilisearch tenant token with the policy filter', function () {
    [$header, $payload, $signature] = explode('.', minted('meilisearch'));
    $decode = fn (string $part) => json_decode(base64_decode(strtr($part, '-_', '+/')), true);

    expect($decode($header)['alg'])->toBe('HS256');
    expect($signature)->toBe(rtrim(strtr(base64_encode(hash_hmac('sha256', "{$header}.{$payload}", 'conformance-meili-key', true)), '+/', '-_'), '='));
    expect($decode($payload))->toMatchArray(['apiKeyUid' => '00000000-0000-4000-8000-000000000001', 'searchRules' => ['books' => ['filter' => 'owner = "ada"']]]);
});

it('mints an Algolia secured key with the policy filter', function () {
    $decoded = base64_decode(minted('algolia'));
    $query = substr($decoded, 64);
    parse_str($query, $params);

    expect(substr($decoded, 0, 64))->toBe(hash_hmac('sha256', $query, 'conformance-algolia-key'));
    expect($params)->toMatchArray(['filters' => 'owner:"ada"', 'restrictIndices' => 'books']);
    expect((int) $params['validUntil'])->toBeGreaterThan(time());
});

it('puts the filter of each user in the token of that user', function () {
    $json = json_decode(substr(base64_decode(minted('typesense', 'bob')), 48), true);

    expect($json['filter_by'])->toBe('owner:=`bob`');
});

it('refuses a token that the closure policy refuses', function () {
    mint('algolia', 'books', 'bob')->assertStatus(403)->assertJsonPath('errors.0.code', 'forbidden');
});

it('refuses a provider or an index that the host did not configure', function () {
    mint('pinecone')->assertStatus(404)->assertJsonPath('errors.0.code', 'not-found');
    mint('typesense', 'no-such-index')->assertStatus(404)->assertJsonPath('errors.0.code', 'not-found');
});

it('writes the policy filter in the syntax of each engine', function () {
    $terms = ['owner' => 'ada', 'level' => 2, 'open' => true];

    expect(Scribe\Laravel\Tokens::engineFilter('typesense', $terms))->toBe('owner:=`ada` && level:=2 && open:=true');
    expect(Scribe\Laravel\Tokens::engineFilter('meilisearch', $terms))->toBe('owner = "ada" AND level = 2 AND open = true');
    expect(Scribe\Laravel\Tokens::engineFilter('algolia', $terms))->toBe('owner:"ada" AND level:2 AND open:true');
});
