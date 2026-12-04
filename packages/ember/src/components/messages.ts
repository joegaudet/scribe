import type { SearchErrorKind } from '@scribe-ts/core'

/** The message that `<s.Error>` shows for each kind of search error. */
export const ERROR_MESSAGES: Record<SearchErrorKind, string> = {
  network: 'The search service did not answer.',
  auth: 'The search key is not valid.',
  'not-found': 'The search index does not exist.',
  'bad-query': 'The search service refused the query.',
  'rate-limit': 'There are too many searches. Wait, then try again.',
  unsupported: 'This search is not available.',
  engine: 'The search service failed.',
}
