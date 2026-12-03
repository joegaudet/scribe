// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { comboOf, isField, keyLabels, normalize, resolveKey } from '../src/keys.ts'
import { defineCommand } from '../src/command.ts'

const run = () => undefined

describe('normalize', () => {
  it('writes Mod as Meta on macOS and as Control on other platforms', () => {
    expect(normalize('Mod+Shift+K', true)).toBe('shift+meta+k')
    expect(normalize('Mod+Shift+K', false)).toBe('ctrl+shift+k')
  })

  it('puts the modifiers in one order', () => {
    expect(normalize('shift+ctrl+alt+a', false)).toBe('ctrl+alt+shift+a')
  })
})

describe('comboOf', () => {
  it('reads a keyboard event', () => {
    const event = new KeyboardEvent('keydown', { key: 'K', metaKey: true, shiftKey: true })
    expect(comboOf(event)).toBe('shift+meta+k')
  })

  it('reads the key of a letter from its code when Alt changes the letter', () => {
    const event = new KeyboardEvent('keydown', { key: 'å', code: 'KeyA', altKey: true })
    expect(comboOf(event)).toBe('alt+a')
  })
})

describe('keyLabels', () => {
  it('shows symbols on macOS and words on other platforms', () => {
    expect(keyLabels('Mod+Shift+K', true)).toEqual(['⇧', '⌘', 'K'])
    expect(keyLabels('Mod+Shift+K', false)).toEqual(['Ctrl', 'Shift', 'K'])
    expect(keyLabels('Alt+Enter', true)).toEqual(['⌥', '↵'])
  })
})

describe('isField', () => {
  it('knows inputs, text areas and editable elements', () => {
    const div = document.createElement('div')
    div.setAttribute('contenteditable', 'true')
    expect(isField(document.createElement('input'))).toBe(true)
    expect(isField(document.createElement('textarea'))).toBe(true)
    expect(isField(div)).toBe(true)
    expect(isField(document.createElement('button'))).toBe(false)
    expect(isField(null)).toBe(false)
  })
})

describe('resolveKey', () => {
  const rename = defineCommand({
    id: 'note.rename',
    title: 'Rename',
    keys: ['Mod+E'],
    needs: ['note'],
    run,
  })
  const edit = defineCommand({ id: 'page.edit', title: 'Edit', keys: ['Mod+E'], run })
  const both = defineCommand({
    id: 'comment.edit',
    title: 'Edit comment',
    keys: ['Mod+E'],
    needs: ['note', 'comment'],
    run,
  })
  const save = defineCommand({ id: 'save', title: 'Save', keys: ['Mod+S'], inFields: true, run })
  const bold = defineCommand({ id: 'bold', title: 'Bold', keys: ['Mod+B'], surface: 'editor', run })
  const hidden = defineCommand({ id: 'x', title: 'X', keys: ['Mod+X'], allowed: () => false, run })
  const commands = [edit, rename, both, save, bold, hidden]
  const at = (combo: string, values: Record<string, string> = {}, extra = {}) =>
    resolveKey(commands, {
      combo,
      mac: false,
      inField: false,
      context: { values, surfaces: [] },
      ...extra,
    })?.id

  it('gives the command whose key matches', () => {
    expect(at('ctrl+e')).toBe('page.edit')
    expect(at('ctrl+q')).toBeUndefined()
  })

  it('gives the command that needs the most context keys', () => {
    expect(at('ctrl+e', { note: '1' })).toBe('note.rename')
    expect(at('ctrl+e', { note: '1', comment: '4' })).toBe('comment.edit')
  })

  it('leaves a key in a field to the field, unless the command sets inFields', () => {
    expect(at('ctrl+e', {}, { inField: true })).toBeUndefined()
    expect(at('ctrl+s', {}, { inField: true })).toBe('save')
  })

  it('answers a surface command only while its surface has the keys', () => {
    expect(at('ctrl+b')).toBeUndefined()
    expect(at('ctrl+b', {}, { context: { values: {}, surfaces: ['editor'] } })).toBe('bold')
  })

  it('skips a command that the host does not allow', () => {
    expect(at('ctrl+x')).toBeUndefined()
  })
})
