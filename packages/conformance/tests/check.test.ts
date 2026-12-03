import { describe, expect, it } from 'vitest'
import { at, ensure, ensureEqual, ConformanceError } from '../src/index.ts'

describe('the checks', () => {
  it('ensure throws a ConformanceError with the message', () => {
    expect(() => ensure(false, 'no catalog')).toThrow(ConformanceError)
    expect(() => ensure(true, 'fine')).not.toThrow()
  })

  it('ensureEqual ignores key order and shows both values', () => {
    expect(() => ensureEqual({ a: 1, b: [2] }, { b: [2], a: 1 }, 'same')).not.toThrow()
    expect(() => ensureEqual({ a: 1 }, { a: 2 }, 'title')).toThrow(
      /title\n {2}expected: \{"a":2\}\n {2}actual: {3}\{"a":1\}/,
    )
  })

  it('at reads a path and gives undefined for a missing step', () => {
    const body = { data: [{ id: '1', attributes: { title: 'A' } }] }
    expect(at(body, 'data', 0, 'attributes', 'title')).toBe('A')
    expect(at(body, 'data', 3, 'id')).toBeUndefined()
    expect(at(null, 'x')).toBeUndefined()
  })
})
