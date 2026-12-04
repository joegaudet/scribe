/** The number of dimensions of `embed()`. */
export const DIMENSIONS = 64

/** FNV-1a, 32 bit, over the UTF-8 bytes of a word. */
function fnv1a(word: string): number {
  let hash = 0x811c9dc5
  for (const byte of new TextEncoder().encode(word)) {
    hash ^= byte
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash
}

/**
 * A deterministic test embedder (feature hashing). Each lower-case word adds 1 to dimension
 * `hash % 64`, or subtracts 1 when bit 31 of the hash is set. The vector is L2-normalized, so
 * cosine, dot product and euclidean distance give the same order.
 *
 * It has no meaning. It only lets the suite check vector search with no model. The vectors
 * of `BOOKS` come from it, and `books.json` has them, so other languages do not compute them.
 */
export function embedText(text: string): number[] {
  const vector: number[] = Array.from({ length: DIMENSIONS }, () => 0)
  for (const word of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    const hash = fnv1a(word)
    vector[hash % DIMENSIONS] = (vector[hash % DIMENSIONS] ?? 0) + (hash & 0x80000000 ? -1 : 1)
  }
  const length = Math.hypot(...vector)
  return length === 0 ? vector : vector.map(value => Math.round((value / length) * 1e6) / 1e6)
}

/** `embedText` as an `Embed` function of `@scribe-ts/core`. */
export const embed = (text: string): Promise<number[]> => Promise.resolve(embedText(text))
