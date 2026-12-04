import { tracked } from '@glimmer/tracking'
import type { CommandContext } from './command.ts'

interface Entry {
  element: Element
  values: Record<string, string>
  surface: string | undefined
}

/** The depth of an element in the DOM, so outer values come first and inner values win. */
const depth = (element: Element) => {
  let count = 0
  for (let node: Element | null = element; node; node = node.parentElement) count++
  return count
}

/**
 * The context values that `{{command-context}}` gives from the DOM (ADR 0008). An element
 * gives its values while it is in the DOM. An element with a surface gives its values and its
 * surface name only while it holds the focus.
 */
export class ContextRegistry {
  private entries = new Set<Entry>()
  /** Moves up on each change, so a view that reads the context renders again. */
  @tracked version = 0
  /** Sees the version change. `{{commandContext}}` sets it to `waitForPromise`, for `settled()`. */
  track: <T>(promise: Promise<T>) => Promise<T> = promise => promise

  /** Adds the values of an element. The result removes them. */
  add(element: Element, values: Record<string, string>, surface?: string): () => void {
    const entry = { element, values, surface }
    this.entries.add(entry)
    this.changed()
    return () => {
      this.entries.delete(entry)
      this.changed()
    }
  }

  // A modifier adds its values while a view renders, and that view can read the version. So
  // the version moves after the render, in a microtask.
  private changed(): void {
    void this.track(Promise.resolve().then(() => this.version++))
  }

  /** The context for the element with the focus (or for no focus). */
  contextFor(focus: Element | null): CommandContext {
    void this.version
    const active = [...this.entries]
      .filter(entry => !entry.surface || (focus !== null && entry.element.contains(focus)))
      .sort((a, b) => depth(a.element) - depth(b.element))
    return {
      values: Object.assign({}, ...active.map(entry => entry.values)) as Record<string, string>,
      surfaces: active.flatMap(entry => (entry.surface ? [entry.surface] : [])),
    }
  }
}

/** The registry of the page. `{{command-context}}` and the palette use it by default. */
export const contexts = new ContextRegistry()
