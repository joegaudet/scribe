<?php

declare(strict_types=1);

namespace Scribe\Laravel;

use Opis\JsonSchema\Errors\ValidationError;
use Opis\JsonSchema\Validator;

/** Checks the arguments of a run against the JSON Schema of the command, with opis/json-schema. */
final class Schema
{
    /**
     * Gives one problem for each field that does not match. The pointer is below the arguments,
     * for example `/title`.
     *
     * @return list<array{pointer: string, detail: string}>
     */
    public static function check(array $schema, mixed $value): array
    {
        $validator = new Validator;
        $validator->setMaxErrors(100);
        $schema = json_decode(json_encode($schema, JSON_THROW_ON_ERROR));
        $error = $validator->validate($value, $schema)->error();

        return $error === null ? [] : self::problems($error);
    }

    /** @return list<array{pointer: string, detail: string}> */
    private static function problems(ValidationError $error): array
    {
        if ($error->subErrors() !== []) {
            return array_merge(...array_map(self::problems(...), $error->subErrors()));
        }
        $path = $error->data()->fullPath();
        if ($error->keyword() === 'required') {
            return array_map(
                fn ($name) => ['pointer' => self::pointer([...$path, $name]), 'detail' => 'is required'],
                $error->args()['missing'] ?? [],
            );
        }

        return [['pointer' => self::pointer($path), 'detail' => self::detail($error)]];
    }

    /** @param  list<string|int>  $path */
    private static function pointer(array $path): string
    {
        return implode('', array_map(fn ($key) => '/'.str_replace(['~', '/'], ['~0', '~1'], (string) $key), $path));
    }

    private static function detail(ValidationError $error): string
    {
        $message = $error->message();
        foreach ($error->args() as $name => $value) {
            $message = str_replace('{'.$name.'}', is_scalar($value) ? (string) $value : json_encode($value), $message);
        }

        return $message;
    }
}
