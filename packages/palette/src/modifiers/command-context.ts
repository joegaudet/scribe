import { modifier } from 'ember-modifier'
import { waitForPromise } from '@ember/test-waiters'
import { contexts, type ContextRegistry } from '../context.ts'

export interface CommandContextSignature {
  Element: Element
  Args: {
    Named: {
      /** The commands with this `surface` answer their keys while this element holds the focus. */
      surface?: string
      /** The registry. The default is the registry of the page. */
      registry?: ContextRegistry
      /** The context values, for example `note=this.note.id`. */
      [key: string]: string | number | ContextRegistry | null | undefined
    }
  }
}

/**
 * `{{commandContext note=this.note.id}}` gives context values to the commands while the element
 * is in the DOM (ADR 0008). `surface="editor"` makes the element a surface.
 */
export const commandContext = modifier<CommandContextSignature>((element, _positional, named) => {
  const { surface, registry = contexts, ...rest } = named
  const values: Record<string, string> = {}
  for (const [key, value] of Object.entries(rest))
    if (value !== null && value !== undefined && typeof value !== 'object')
      values[key] = String(value)
  const target = registry as ContextRegistry
  target.track = waitForPromise
  return target.add(element, values, typeof surface === 'string' ? surface : undefined)
})
