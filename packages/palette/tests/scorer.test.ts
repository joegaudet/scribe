import { describe, expect, it } from 'vitest'
import { rank, score } from '../src/scorer.ts'

describe('score', () => {
  it('gives 1 for an empty query and 0 when a letter is missing', () => {
    expect(score('Rename the note', '')).toBe(1)
    expect(score('Rename the note', 'xyz')).toBe(0)
    expect(score('Rename', 'emanr')).toBe(0)
  })

  it('does not see case', () => {
    expect(score('Rename', 'REN')).toBe(score('rename', 'ren'))
  })

  it('ranks an exact match over a prefix, a prefix over word starts, word starts over scattered letters', () => {
    const exact = score('note', 'note')
    const prefix = score('notebook', 'note')
    const words = score('New Old Tall Elm', 'note')
    const scattered = score('xnxoxtxe', 'note')
    expect(exact).toBeGreaterThan(prefix)
    expect(prefix).toBeGreaterThan(words)
    expect(words).toBeGreaterThan(scattered)
    expect(scattered).toBeGreaterThan(0)
  })

  it('finds the best match, not the first', () => {
    // The first "r" is in "Archive", but the word "Rename" is the better match.
    expect(score('Archive or Rename', 'ren')).toBeGreaterThan(score('Archive or Rxexn', 'ren'))
  })
})

describe('rank', () => {
  const items = [
    { id: 'a', title: 'Archive the note' },
    { id: 'r', title: 'Rename the note', aliases: ['retitle'] },
    { id: 'd', title: 'Delete the note' },
  ]

  it('keeps only the matches, best first', () => {
    expect(rank(items, 'ren').map(i => i.id)[0]).toBe('r')
    expect(rank(items, 'del').map(i => i.id)).toEqual(['d'])
    expect(rank(items, 'note')).toHaveLength(3)
  })

  it('matches the aliases', () => {
    expect(rank(items, 'retit').map(i => i.id)).toEqual(['r'])
  })

  it('raises the recents', () => {
    expect(rank(items, 'note').map(i => i.id)[0]).not.toBe('d')
    expect(rank(items, 'note', { recents: ['d'] }).map(i => i.id)[0]).toBe('d')
  })
})
