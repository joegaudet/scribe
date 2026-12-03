import type {
  CommandOptionAttributes,
  CommandStep,
  JsonSchema,
  RunStatus,
} from '@scribe-ts/protocol'
import type { FakeStore } from './store'

/** What a command gets when it runs. */
export interface RunContext {
  args: Record<string, unknown>
  context: Record<string, string>
  user: string
  /** The version of `If-Match`, or null for no check. */
  ifMatch: number | null
  store: FakeStore
}

/** One answer of a job, in order: each GET of the run gives the next one. */
export interface JobStep {
  status: Exclude<RunStatus, 'queued'>
  progress?: number
  result?: unknown
}

/** The return value of a command: a result, or a job (the run answers 202). */
export type RunOutcome = { result?: unknown } | { job: JobStep[] }

export interface FakeCommand {
  id: string
  title: string
  section?: string
  aliases?: string[]
  keys?: string[]
  needs?: string[]
  arguments?: JsonSchema
  steps?: CommandStep[]
  undoable?: boolean
  /** The policy hook. The default allows every user. */
  allowed?(user: string, context: Record<string, string>): boolean
  /** All options of a step for the typed text. The server cuts them into pages. */
  options?(step: string, q: string, store: FakeStore): CommandOptionAttributes[]
  run?(context: RunContext): RunOutcome | void
}

export interface FakeServerConfig {
  commands: FakeCommand[]
  /** Fills the store. It runs at the start and on `POST /test/reset`. */
  seed?(store: FakeStore): void
  /** The scope of a logged write that has no `X-Command` scope. */
  scopeOf?(command: FakeCommand, context: Record<string, string>): string | null
  /** The mount path of the routes. The default is `/scribe`. */
  mount?: string
  /** True: the server has `POST /test/reset` and reads `X-Test-User`. */
  testRoutes?: boolean
  /** The user of a request without `X-Test-User`. The default is `ada`. */
  defaultUser?: string
}
