import type { Hit, SearchProvider } from '@scribe-ts/core'

/** The context of the palette: the values of `{{command-context}}` and the active surfaces. */
export interface CommandContext {
  values: Record<string, string>
  /** The surfaces that hold the focus now, inner surface last. */
  surfaces: string[]
}

/** One option of a step. */
export interface Option {
  label: string
  /** The value that the run gets for the step. */
  value: string
  description?: string
  /** A short kind label, for example "Note". */
  kind?: string
  /** The data of the preview pane. */
  preview?: Record<string, unknown>
}

export interface OptionPage {
  options: Option[]
  /** The cursor of the next page, or null on the last page. */
  next: string | null
}

/** A function that gives one page of options for the typed text. */
export type OptionLoader = (
  q: string,
  page: { cursor: string | null; signal: AbortSignal },
) => Promise<OptionPage>

/** The options of a step from a search provider. */
export interface SearchOptions {
  search: SearchProvider
  index: string
  /** Makes an option of a hit. The default reads `title` or `name`. */
  toOption?: (hit: Hit) => Option
  perPage?: number
}

export interface Step {
  /** The argument name. The run gets the chosen value under this key. */
  name: string
  /** The prompt of the step, for example "Choose a note". */
  title: string
  options: OptionLoader | SearchOptions
  /** True: the palette shows the preview pane of the active option. */
  preview?: boolean
}

/** What a run gets. */
export interface RunApi {
  /** The chosen value of each step, by step name. */
  args: Record<string, string>
  context: Record<string, string>
  /** Aborts when the user closes the palette. */
  signal: AbortSignal
  /** Shows the progress of a long run, from 0 to 1. */
  progress(value: number): void
  /** The group of the user action, a UUID. Server commands send it as `X-Command-Group`. */
  group: string
  /** Tells the palette that the server log has the run, so the undo stack can undo it. */
  logged(entry: { scope: string; group: string | null; seq: number | null }): void
}

export interface Command {
  id: string
  title: string
  /** The section id. The default is `app`, or `page` for a command with needs. */
  section?: string
  /** Extra words that the scorer matches. */
  aliases?: readonly string[]
  /** Key bindings, for example `Mod+Shift+K`. `Mod` is ⌘ on macOS and Ctrl elsewhere. */
  keys?: readonly string[]
  /** The context keys that the command needs. */
  needs?: readonly string[]
  /** The command answers its keys only while this surface holds the focus. */
  surface?: string
  /** The keys work in a text field too. */
  inFields?: boolean
  steps?: readonly Step[]
  /** Runs the command. The return value goes to `undo()` and to `onResult` of the palette. */
  run(api: RunApi): unknown
  /** Reverts the run. It gets the return value of `run()`. */
  undo?(value: unknown, api: { context: Record<string, string> }): unknown
  /** The policy of the host. False hides the command. */
  allowed?(context: Record<string, string>): boolean
}

/** Defines a command in a module (ADR 0008). */
export function defineCommand<C extends Command>(command: C): Readonly<C> {
  if (!/^[a-z][\w.-]*$/i.test(command.id))
    throw new TypeError(`defineCommand: bad id "${command.id}".`)
  return Object.freeze({ ...command })
}

/** True when the context has each key that the command needs, and the host allows it. */
export function available(command: Command, context: CommandContext): boolean {
  if ((command.needs ?? []).some(key => !(key in context.values))) return false
  return command.allowed?.(context.values) ?? true
}
