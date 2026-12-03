import type { SearchProvider } from '@scribe-ts/core'

/**
 * One provider of the search suite: the default export of a file in
 * `packages/conformance/suite/providers.d/`. An adapter track adds its own file and edits no
 * other file. The suite runs the provider only when each variable of `requires` is set, so a
 * real engine runs only where its URL is set (ADR 0005).
 */
export interface ProviderEntry {
  /** The name in the test output. */
  name: string
  /** Environment variables, for example `TYPESENSE_URL`. */
  requires?: string[]
  /** Seconds for `setup`. The default is 60. */
  timeout?: number
  /** Loads `BOOKS` into the index `books` of the engine. It runs once, before the cases. */
  setup?(): Promise<void>
  /** Gives the provider. It runs after `setup`. */
  make(): SearchProvider | Promise<SearchProvider>
  /** Deletes what `setup` made. It runs once, after the cases. */
  teardown?(): Promise<void>
}
