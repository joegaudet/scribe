import { describe, expect, it } from 'vitest'
import {
  HEADERS,
  formatCommandHeader,
  parseCommandHeader,
  parseIfMatch,
  parseUuidHeader,
  readCommandHeaders,
} from '../src/index.ts'

describe('parseCommandHeader', () => {
  it('reads an id and a scope', () => {
    expect(parseCommandHeader('book.archive; scope=shelf:12')).toEqual({
      ok: true,
      value: { id: 'book.archive', scope: 'shelf:12' },
    })
  })

  it('reads an id with no scope', () => {
    expect(parseCommandHeader('book.archive')).toEqual({
      ok: true,
      value: { id: 'book.archive', scope: null },
    })
  })

  it('accepts white space around the parts', () => {
    expect(parseCommandHeader('  book.archive ;  scope=shelf:12 ')).toEqual({
      ok: true,
      value: { id: 'book.archive', scope: 'shelf:12' },
    })
  })

  it('gives null for an empty header', () => {
    expect(parseCommandHeader('')).toEqual({ ok: true, value: null })
    expect(parseCommandHeader(null)).toEqual({ ok: true, value: null })
  })

  it.each([
    ['Book.archive', 'an id that starts with a capital'],
    ['1book', 'an id that starts with a digit'],
    ['book archive', 'a space in the id'],
    ['book.archive; scope=shelf', 'a scope with no id part'],
    ['book.archive; scope=Shelf:12', 'a scope kind with a capital'],
    ['book.archive; scope=shelf:x', 'a scope id that is not a number'],
    ['book.archive; other=1', 'an unknown parameter'],
    [`b${'x'.repeat(200)}`, 'an id longer than 200 characters'],
  ])('refuses %s (%s)', value => {
    const result = parseCommandHeader(value)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('bad-header')
      expect(result.error.status).toBe('400')
      expect(result.error.source).toEqual({ header: HEADERS.command })
    }
  })

  it('formats what it parses', () => {
    const value = { id: 'book.archive', scope: 'shelf:12' }
    expect(parseCommandHeader(formatCommandHeader(value))).toEqual({ ok: true, value })
    expect(formatCommandHeader({ id: 'nav.home', scope: null })).toBe('nav.home')
  })
})

describe('parseIfMatch', () => {
  it.each([
    ['2', 2],
    ['"2"', 2],
    ['W/"2"', 2],
    [' 7 ', 7],
  ])('reads %s as %d', (value, version) => {
    expect(parseIfMatch(value)).toEqual({ ok: true, value: version })
  })

  it('gives null for `*` and for no header: no version check', () => {
    expect(parseIfMatch('*')).toEqual({ ok: true, value: null })
    expect(parseIfMatch(undefined)).toEqual({ ok: true, value: null })
  })

  it.each(['abc', '-1', '1.5', '"x"', 'W/2'])('refuses %s', value => {
    const result = parseIfMatch(value)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.source).toEqual({ header: HEADERS.ifMatch })
  })
})

describe('parseUuidHeader', () => {
  it('reads a UUID and makes it lower case', () => {
    expect(parseUuidHeader(HEADERS.group, 'F47AC10B-58CC-4372-A567-0E02B2C3D479')).toEqual({
      ok: true,
      value: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    })
  })

  it('refuses a value that is not a UUID, and names the header', () => {
    const result = parseUuidHeader(HEADERS.clientId, 'not-a-uuid')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.source).toEqual({ header: HEADERS.clientId })
  })
})

describe('readCommandHeaders', () => {
  it('reads all four headers from a Headers object, with any case of name', () => {
    const headers = new Headers({
      'x-command': 'book.archive; scope=shelf:12',
      'X-Command-Group': 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      'x-command-client-id': '9b2e4f6a-1c3d-4e5f-8a9b-0c1d2e3f4a5b',
      'if-match': 'W/"3"',
    })
    expect(readCommandHeaders(name => headers.get(name))).toEqual({
      ok: true,
      value: {
        command: { id: 'book.archive', scope: 'shelf:12' },
        group: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
        clientId: '9b2e4f6a-1c3d-4e5f-8a9b-0c1d2e3f4a5b',
        ifMatch: 3,
      },
    })
  })

  it('gives nulls when no header is there', () => {
    expect(readCommandHeaders(() => null)).toEqual({
      ok: true,
      value: { command: null, group: null, clientId: null, ifMatch: null },
    })
  })

  it('gives every error, not only the first', () => {
    const result = readCommandHeaders(
      name => ({ 'x-command': 'Bad', 'if-match': 'x' })[name] ?? null,
    )
    expect(result.ok).toBe(false)
    if (!result.ok)
      expect(result.errors.map(e => e.source?.header)).toEqual(['X-Command', 'If-Match'])
  })
})
