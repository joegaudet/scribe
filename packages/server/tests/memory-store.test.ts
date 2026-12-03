import { describe, expect, it } from 'vitest'
import { memoryStore, type NewCommand } from '../src/index.ts'

const command: NewCommand = {
  command: 'note.create',
  scope: 'notes:1',
  group: null,
  actor: null,
  clientId: null,
  changes: [],
}

describe('memoryStore', () => {
  it('opens one transaction at a time, so two writes do not get the same seq', async () => {
    const store = memoryStore()
    const first = await store.open()
    let opened = false
    const second = store.open().then(tx => {
      opened = true
      return tx
    })
    await new Promise(resolve => setTimeout(resolve, 10))
    expect(opened).toBe(false)
    expect(await first.append(command)).toBe(1)
    await first.commit()
    expect(await (await second).append(command)).toBe(2)
  })

  it('opens the next transaction after a rollback', async () => {
    const store = memoryStore()
    const first = await store.open()
    await first.append(command)
    await first.rollback()
    const second = await store.open()
    expect(await second.append(command)).toBe(1)
    await second.commit()
  })
})
