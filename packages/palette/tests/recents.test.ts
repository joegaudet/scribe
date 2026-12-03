// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { Recents } from '../src/recents.ts'

describe('Recents', () => {
  beforeEach(() => localStorage.clear())

  it('keeps the newest ids first, once each, up to the limit', () => {
    const recents = new Recents({ limit: 2 })
    recents.add('a')
    recents.add('b')
    recents.add('a')
    recents.add('c')
    expect(recents.ids).toEqual(['c', 'a'])
  })

  it('keeps the ids in local storage when it has a key', () => {
    new Recents({ storageKey: 'r' }).add('a')
    expect(new Recents({ storageKey: 'r' }).ids).toEqual(['a'])
  })
})
