<?php

declare(strict_types=1);

namespace Scribe\Laravel\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Scribe\Laravel\Http\CommandHeaders;
use Scribe\Laravel\Journal;
use Scribe\Laravel\Models\LoggedCommand;
use Scribe\Laravel\Scribe;
use Symfony\Component\HttpFoundation\Response;

/**
 * The write wrapper of ADR 0010, for the host's own write routes (alias `scribe.command`). It
 * reads the command headers, runs the route in one transaction, and logs the writes that the
 * host code records with `Scribe::record()`. A response that is not 2xx rolls back all of it.
 */
final class WriteCommand
{
    public function __construct(private readonly Scribe $scribe, private readonly Journal $journal) {}

    public function handle(Request $request, Closure $next): Response
    {
        // A request that is not a command keeps its own headers, for example an ETag in If-Match.
        if (trim((string) $request->headers->get('X-Command')) === '') {
            return $next($request);
        }
        $headers = CommandHeaders::fromRequest($request);
        $actor = $this->scribe->actorId($this->scribe->user($request));
        if ($headers->clientId !== null) {
            $first = LoggedCommand::query()->where('actor', $actor)->where('client_id', $headers->clientId)->whereNotNull('response')->first();
            if ($first !== null) {
                return response($first->response['body'], 200, $first->response['headers'])->header('X-Command-Seq', (string) $first->seq);
            }
        }
        [$response, $log] = $this->journal->run(
            $headers->command,
            $headers->scope,
            $actor,
            $headers,
            fn () => $next($request),
            fn (Response $response, ?LoggedCommand $log) => $response->isSuccessful()
                && ($log === null || $log->update(['response' => ['body' => $response->getContent(), 'headers' => ['Content-Type' => $response->headers->get('Content-Type')]]])),
        );
        if ($log !== null) {
            $response->headers->set('X-Command-Seq', (string) $log->seq);
        }

        return $response;
    }
}
