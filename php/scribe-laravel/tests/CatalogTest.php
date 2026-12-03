<?php

declare(strict_types=1);

it('lists every command for Ada, with the JSON:API media type', function () {
    $response = $this->get('/scribe/commands?filter[context]=note', api());

    $response->assertOk();
    expect($response->headers->get('Content-Type'))->toStartWith('application/vnd.api+json');
    $ids = collect($response->json('data'))->pluck('id')->sort()->values()->all();
    expect($ids)->toBe(['admin.purge', 'nav.home', 'note.create', 'note.delete', 'note.export', 'note.open', 'note.rename']);
});

it('gives the attributes of a command', function () {
    $data = collect($this->get('/scribe/commands', api())->json('data'))->keyBy('id');

    expect($data['note.rename'])->toMatchArray(['type' => 'commands']);
    expect($data['note.rename']['attributes'])->toMatchArray(['needs' => ['note'], 'undoable' => true]);
    expect($data['note.rename']['attributes']['arguments']['required'])->toBe(['title']);
    expect($data['note.open']['attributes']['steps'])->toBe([
        ['name' => 'note', 'title' => 'Choose a note', 'source' => 'server', 'preview' => true],
    ]);
});

it('writes an empty schema as a JSON object', function () {
    $body = $this->get('/scribe/commands', api())->getContent();

    expect($body)->toContain('"properties":{}');
});

it('hides a command that the Gate refuses', function () {
    $ids = collect($this->get('/scribe/commands', api(['X-Test-User' => 'bob']))->json('data'))->pluck('id');

    expect($ids)->not->toContain('admin.purge');
    expect($ids)->toContain('note.create');
});

it('hides a command whose context the client does not have', function () {
    $ids = collect($this->get('/scribe/commands?filter[context]=', api())->json('data'))->pluck('id');

    expect($ids)->not->toContain('note.rename');
    expect($ids)->toContain('note.create');
});
