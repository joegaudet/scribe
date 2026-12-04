/** A failed conformance check. The message names what the server did wrong. */
export class ConformanceError extends Error {
  override readonly name = 'ConformanceError'
}

/** Fails the case when `condition` is false. */
export function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new ConformanceError(message)
}

/** Fails the case when `actual` and `expected` are not the same JSON value. Key order does not matter. */
export function ensureEqual(actual: unknown, expected: unknown, message: string): void {
  if (canonical(actual) !== canonical(expected))
    throw new ConformanceError(
      `${message}\n  expected: ${canonical(expected)}\n  actual:   ${canonical(actual)}`,
    )
}

function canonical(value: unknown): string {
  return JSON.stringify(sortKeys(value)) ?? 'undefined'
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, sortKeys(item)]),
    )
  return value
}
