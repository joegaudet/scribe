// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { ContextRegistry } from '../src/context.ts'

describe('ContextRegistry', () => {
  it('joins the values of each element in the DOM, inner values last', () => {
    document.body.innerHTML =
      '<main id="page"><section id="note"><button id="b"></button></section></main>'
    const registry = new ContextRegistry()
    const inner = registry.add(document.getElementById('note')!, { note: '2' })
    registry.add(document.getElementById('page')!, { note: '1', page: 'notes' })
    expect(registry.contextFor(null).values).toEqual({ note: '2', page: 'notes' })
    inner()
    expect(registry.contextFor(null).values).toEqual({ note: '1', page: 'notes' })
  })

  it('gives the values and the name of a surface only while it holds the focus', () => {
    document.body.innerHTML = '<div id="a"><input id="ia"></div><div id="b"><input id="ib"></div>'
    const registry = new ContextRegistry()
    registry.add(document.getElementById('a')!, { block: 'a' }, 'editor')
    registry.add(document.getElementById('b')!, { block: 'b' }, 'editor')
    expect(registry.contextFor(null)).toEqual({ values: {}, surfaces: [] })
    expect(registry.contextFor(document.getElementById('ib'))).toEqual({
      values: { block: 'b' },
      surfaces: ['editor'],
    })
  })

  it('changes its version after each change, for the views that read it', async () => {
    const registry = new ContextRegistry()
    const before = registry.version
    registry.add(document.body, { a: '1' })
    await Promise.resolve()
    expect(registry.version).toBeGreaterThan(before)
  })
})
