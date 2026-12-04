<?php

declare(strict_types=1);

namespace Scribe\Laravel\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scribe\Laravel\Command;
use Scribe\Laravel\Http\JsonApi;
use Scribe\Laravel\Scribe;
use Scribe\Laravel\ScribeException;
use stdClass;

/** `GET /commands` (the catalog) and `GET /commands/{id}/options` (the step options). */
final class CommandController
{
    public function __construct(private readonly Scribe $scribe) {}

    public function index(Request $request): JsonResponse
    {
        $query = JsonApi::query($request);
        // No filter lists all allowed commands. An empty filter means "the client has no context".
        $have = is_array($query['filter'] ?? null) && array_key_exists('context', $query['filter'])
            ? array_filter(array_map('trim', explode(',', (string) $query['filter']['context'])))
            : null;
        $user = $this->scribe->user($request);
        $data = [];
        foreach ($this->scribe->all() as $command) {
            if ($this->scribe->allows($user, $command, []) && ($have === null || array_diff($command->needs, $have) === [])) {
                $data[] = $this->resource($command);
            }
        }

        return JsonApi::response(200, ['data' => $data]);
    }

    public function options(Request $request, string $id): JsonResponse
    {
        $command = $this->scribe->command($id) ?? throw ScribeException::notFound("Command {$id}");
        $user = $this->scribe->user($request);
        if (! $this->scribe->allows($user, $command, [])) {
            throw ScribeException::forbidden();
        }
        $query = JsonApi::query($request);
        $step = $query['filter']['step'] ?? null;
        if (! is_string($step) || $step === '') {
            throw ScribeException::make(422, 'invalid-arguments', 'filter[step] is required', ['source' => ['parameter' => 'filter[step]']]);
        }
        $q = (string) ($query['filter']['q'] ?? '');
        $size = JsonApi::pageSize($query);
        $start = JsonApi::cursor($query);
        // shortcut: the command gives all options and Scribe cuts the page; a command with many options can filter in options() first.
        $all = array_values([...$command->options($step, $q, $user)]);
        $data = [];
        foreach (array_slice($all, $start, $size) as $n => $option) {
            $data[] = ['type' => 'command-options', 'id' => "{$id}:{$step}:{$option['value']}:".($start + $n), 'attributes' => $option];
        }
        $next = $start + $size < count($all) ? JsonApi::next($request, $query, $start + $size) : null;

        return JsonApi::response(200, ['data' => $data, 'links' => ['next' => $next]]);
    }

    private function resource(Command $command): array
    {
        $attributes = ['title' => $command->title];
        if ($command->section !== null) {
            $attributes['section'] = $command->section;
        }
        if ($command->aliases !== []) {
            $attributes['aliases'] = $command->aliases;
        }
        if ($command->keys !== []) {
            $attributes['keys'] = $command->keys;
        }
        $attributes['needs'] = $command->needs;
        $attributes['arguments'] = $command->arguments() ?: new stdClass;
        if ($command->steps !== []) {
            $attributes['steps'] = $command->steps;
        }
        $attributes['undoable'] = $command->undoable;

        return ['type' => 'commands', 'id' => $command->id, 'attributes' => $attributes];
    }
}
