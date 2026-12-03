import type { Feature } from './types'

/** The kinds of search error. The `<Search>` error part shows a message for each kind. */
export type SearchErrorKind =
  /** The network failed, or the engine did not answer. */
  | 'network'
  /** The key is wrong, expired or has no access. 401 or 403. */
  | 'auth'
  /** The index does not exist. 404. */
  | 'not-found'
  /** The engine refused the query. 400 or 422. */
  | 'bad-query'
  /** Too many requests. 429. */
  | 'rate-limit'
  /** The query needs a feature that the provider does not have. */
  | 'unsupported'
  /** The engine failed. 5xx. */
  | 'engine'

export class SearchError extends Error {
  override readonly name = 'SearchError'

  constructor(
    readonly kind: SearchErrorKind,
    message: string,
    readonly options: { provider: string; status?: number; raw?: unknown; cause?: unknown },
  ) {
    super(message, { cause: options.cause })
  }

  get provider(): string {
    return this.options.provider
  }

  get status(): number | undefined {
    return this.options.status
  }

  /** The error kind for an HTTP status. */
  static kindOf(status: number): SearchErrorKind {
    if (status === 401 || status === 403) return 'auth'
    if (status === 404) return 'not-found'
    if (status === 400 || status === 422) return 'bad-query'
    if (status === 429) return 'rate-limit'
    return 'engine'
  }

  static unsupported(provider: string, feature: Feature): SearchError {
    return new SearchError('unsupported', `${provider} does not support ${feature}.`, { provider })
  }
}
