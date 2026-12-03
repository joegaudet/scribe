<?php

declare(strict_types=1);

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Scribe\Laravel\Facades\Scribe;
use Workbench\App\Note;

// A host write route with the write wrapper (ADR 0010): it is not a Scribe route.
beforeEach(function () {
    Route::middleware(['api', 'scribe.command'])->patch('notes/{note}', function (Request $request, Note $note) {
        Scribe::ifMatch($note);
        $before = $note->getAttributes();
        $note->update(['title' => $request->input('title')]);
        Scribe::record($note, $before, $note->getAttributes());
        if ($request->input('title') === 'fail') {
            abort(422);
        }

        return response()->json(['title' => $note->title]);
    });
});

it('logs a host write and sets X-Command-Seq', function () {
    $response = $this->patchJson('/notes/1', ['title' => 'A2'], ['X-Command' => 'note.rename; scope=notes:1']);

    $response->assertOk()->assertHeader('X-Command-Seq', '1');
    $entry = $this->get('/scribe/history-entries?filter[scope]=notes:1', api())->json('data.0.attributes');
    expect($entry)->toMatchArray(['command' => 'note.rename', 'scope' => 'notes:1', 'actor' => ['id' => 'ada']]);
});

it('logs nothing without X-Command', function () {
    $this->patchJson('/notes/1', ['title' => 'A2'])->assertOk()->assertHeaderMissing('X-Command-Seq');

    expect(Note::query()->find(1)->title)->toBe('A2');
    expect($this->get('/scribe/history-entries?filter[scope]=notes:1', api())->json('data'))->toBe([]);
});

it('lets a request without X-Command pass with any If-Match', function () {
    $this->patchJson('/notes/1', ['title' => 'A2'], ['If-Match' => '"33a64df5"'])->assertOk();
});

it('refuses a malformed header with 400 and writes nothing', function () {
    $this->patchJson('/notes/1', ['title' => 'A2'], ['X-Command' => 'note.rename', 'If-Match' => 'W/2'])
        ->assertStatus(400)->assertJsonPath('errors.0.source.header', 'If-Match');

    expect(Note::query()->find(1)->title)->toBe('Alpha');
});

it('answers 409 stale for an old If-Match, and writes nothing', function () {
    $this->patchJson('/notes/1', ['title' => 'A2'], ['X-Command' => 'note.rename; scope=notes:1', 'If-Match' => '"7"'])
        ->assertStatus(409)->assertJsonPath('errors.0.code', 'stale')->assertJsonPath('errors.0.meta.version', 1);

    expect(Note::query()->find(1)->title)->toBe('Alpha');
});

it('rolls back the write and the log when the response is an error', function () {
    $this->patchJson('/notes/1', ['title' => 'fail'], ['X-Command' => 'note.rename; scope=notes:1'])->assertStatus(422);

    expect(Note::query()->find(1)->title)->toBe('Alpha');
    expect($this->get('/scribe/history-entries?filter[scope]=notes:1', api())->json('data'))->toBe([]);
});

it('answers a retry with the first response and applies nothing', function () {
    $headers = ['X-Command' => 'note.rename; scope=notes:1', 'X-Command-Client-Id' => '00000000-0000-4000-8000-000000000009'];
    $this->patchJson('/notes/1', ['title' => 'A2'], $headers)->assertOk();
    $retry = $this->patchJson('/notes/1', ['title' => 'A3'], $headers);

    $retry->assertStatus(200)->assertJson(['title' => 'A2'])->assertHeader('X-Command-Seq', '1');
    expect(Note::query()->find(1))->title->toBe('A2')->version->toBe(2);
});

it('can undo a host write', function () {
    $this->patchJson('/notes/1', ['title' => 'A2'], ['X-Command' => 'note.rename; scope=notes:1']);
    $entry = $this->get('/scribe/history-entries?filter[scope]=notes:1', api())->json('data.0.id');

    $this->postJson('/scribe/undos', ['data' => ['type' => 'undos', 'attributes' => ['entry' => $entry]]], api())->assertStatus(201);
    expect(Note::query()->find(1)->title)->toBe('Alpha');
});
