<?php

declare(strict_types=1);

namespace Scribe\Laravel\Http;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Helpers for the JSON:API documents of the protocol (docs/protocol.md). */
final class JsonApi
{
    public const MEDIA_TYPE = 'application/vnd.api+json';

    public static function response(int $status, mixed $body, ?int $seq = null): JsonResponse
    {
        $response = new JsonResponse($body, $status, ['Content-Type' => self::MEDIA_TYPE], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        if ($seq !== null) {
            $response->headers->set('X-Command-Seq', (string) $seq);
        }

        return $response;
    }

    public static function error(int $status, string $code, string $title, array $extra = []): array
    {
        return ['status' => (string) $status, 'code' => $code, 'title' => $title, ...$extra];
    }

    /**
     * The query parameters as the client sent them. The global middleware of Laravel changes an
     * empty value to null, and `filter[context]=` must stay an empty string.
     */
    public static function query(Request $request): array
    {
        parse_str((string) $request->server('QUERY_STRING', ''), $query);

        return $query;
    }

    /** The request body as objects, so that `{}` stays an object for the JSON Schema check. */
    public static function body(Request $request): object
    {
        $body = json_decode($request->getContent());

        return is_object($body) ? $body : new \stdClass;
    }

    /** The page size of `page[size]`: 20 by default, 100 at most. */
    public static function pageSize(array $query): int
    {
        $size = filter_var($query['page']['size'] ?? 20, FILTER_VALIDATE_INT);

        return $size !== false && $size > 0 ? min($size, 100) : 20;
    }

    /** The offset of `page[cursor]`. */
    public static function cursor(array $query): int
    {
        $cursor = filter_var($query['page']['cursor'] ?? 0, FILTER_VALIDATE_INT);

        return $cursor !== false && $cursor > 0 ? $cursor : 0;
    }

    /** The link to the next page: the same query with a new cursor. */
    public static function next(Request $request, array $query, int $cursor): string
    {
        $query['page'] = ['size' => self::pageSize($query), 'cursor' => (string) $cursor];

        return $request->url().'?'.http_build_query($query);
    }
}
