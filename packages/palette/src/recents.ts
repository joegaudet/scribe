import { tracked } from '@glimmer/tracking'

/** The ids of the commands that the user ran last, newest first. */
export class Recents {
  @tracked ids: string[] = []
  private readonly limit: number
  private readonly storageKey: string | undefined

  constructor({ limit = 5, storageKey }: { limit?: number; storageKey?: string } = {}) {
    this.limit = limit
    this.storageKey = storageKey
    if (storageKey) {
      try {
        const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
        if (Array.isArray(saved))
          this.ids = saved.filter(id => typeof id === 'string').slice(0, limit)
      } catch {
        // No storage (a private window, or blocked): the recents live in memory only.
      }
    }
  }

  add(id: string): void {
    this.ids = [id, ...this.ids.filter(other => other !== id)].slice(0, this.limit)
    if (!this.storageKey) return
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.ids))
    } catch {
      // As above: memory only.
    }
  }
}
