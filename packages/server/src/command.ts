import type { CommandOptionAttributes, CommandStep, JsonSchema } from '@scribe-ts/protocol'
import type { Actor, Row } from './types'

/** What a command gets when it runs. */
export interface RunContext {
  args: Record<string, unknown>
  context: Record<string, string>
  user: Actor | null
  /** The version of `If-Match`, or null for no check. */
  ifMatch: number | null
  /** The database client of the open transaction (`StoreTransaction.client`). */
  client: unknown
  /** Throws a `StaleError` when `If-Match` is given and `row` is at another version. */
  checkVersion(model: string, row: Row): void
}

/** What the `options` hook of a command gets. */
export interface OptionsInput {
  step: string
  /** The typed text. */
  q: string
  user: Actor | null
}

/**
 * A long command (ADR 0013): an async generator. Each `yield` gives the progress, from 0 to 1.
 * The return value is the result of the run.
 */
export type Job = (context: RunContext) => AsyncGenerator<number, unknown, void>

export interface CommandDefinition {
  /** A dotted id, for example `note.rename`. */
  id: string
  title: string
  section?: string
  aliases?: string[]
  keys?: string[]
  /** The context keys that the command needs. */
  needs?: string[]
  /** The JSON Schema of the arguments. The default is an object with no properties. */
  arguments?: JsonSchema
  steps?: CommandStep[]
  /** True when a run writes through `record()`, so the user can undo it. */
  undoable?: boolean
  /** The policy hook (ADR 0012). The default allows every user. */
  allowed?(user: Actor | null, context: Record<string, string>): boolean | Promise<boolean>
  /** All options of a step for the typed text. The server cuts them into pages. */
  options?(input: OptionsInput): CommandOptionAttributes[] | Promise<CommandOptionAttributes[]>
  /** A fast command. The return value is the result of the run. */
  run?(context: RunContext): unknown
  /** A long command. The run answers 202, and the client polls it. */
  job?: Job
}

/** Defines a command of the Node server (ADR 0011). */
export function defineCommand(definition: CommandDefinition): CommandDefinition {
  if (!/^[a-z][A-Za-z0-9_.]{0,199}$/.test(definition.id))
    throw new TypeError(`defineCommand: "${definition.id}" is not a valid command id.`)
  if (definition.run && definition.job)
    throw new TypeError(`defineCommand: "${definition.id}" has both run and job.`)
  return definition
}
