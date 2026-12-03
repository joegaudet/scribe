<?php

declare(strict_types=1);

use Scribe\Laravel\Http\CommandHeaders;
use Scribe\Laravel\ScribeException;

function headers(array $values): CommandHeaders
{
    return CommandHeaders::read(fn (string $name) => $values[$name] ?? null);
}

function headerErrors(array $values): array
{
    try {
        headers($values);
    } catch (ScribeException $caught) {
        return array_map(fn ($error) => $error['source']['header'], $caught->errors);
    }

    return [];
}

it('reads the command, scope, group, client id and version', function () {
    $read = headers([
        'X-Command' => 'note.rename; scope=notes:1',
        'X-Command-Group' => '00000000-0000-4000-8000-00000000000A',
        'X-Command-Client-Id' => '00000000-0000-4000-8000-000000000001',
        'If-Match' => 'W/"2"',
    ]);

    expect($read)->command->toBe('note.rename')->scope->toBe('notes:1')
        ->group->toBe('00000000-0000-4000-8000-00000000000a')->ifMatch->toBe(2);
});

it('reads each form of If-Match', function (?string $value, ?int $version) {
    expect(headers(['If-Match' => $value])->ifMatch)->toBe($version);
})->with([['2', 2], ['"2"', 2], ['W/"2"', 2], ['*', null], [null, null], ['', null]]);

it('refuses a malformed header and names it', function (array $values, array $names) {
    expect(headerErrors($values))->toBe($names);
})->with([
    'a bad group' => [['X-Command-Group' => 'not-a-uuid'], ['X-Command-Group']],
    'a bad command id' => [['X-Command' => 'Note'], ['X-Command']],
    'a bad scope' => [['X-Command' => 'note.rename; scope=notes'], ['X-Command']],
    'two params' => [['X-Command' => 'note.rename; scope=notes:1; x=1'], ['X-Command']],
    'one quote' => [['If-Match' => '"2'], ['If-Match']],
    'a weak tag with no quotes' => [['If-Match' => 'W/2'], ['If-Match']],
    'all of them' => [['X-Command' => '!', 'X-Command-Client-Id' => 'x', 'If-Match' => 'x'], ['X-Command', 'X-Command-Client-Id', 'If-Match']],
]);
