import type { Doc, SearchResult } from '@scribe-ts/core'

/** A store with a `push()` method, as the WarpDrive store. WarpDrive is not a dependency. */
export interface PushableStore<R = unknown> {
  push(document: { data: { type: string; id: string; attributes: object }[] }): R
}

/**
 * Gives a function that pushes the hits of a result into the store as JSON:API resources, and
 * returns what `store.push()` returns (the records). Give it to `@onResult` of `<Search>`.
 *
 *   <Search @provider={{scribe.books}} @index={{books}} @onResult={{pushHits this.store "book"}}>
 */
export function pushHits<R>(store: PushableStore<R>, type: string) {
  return <T extends Doc>(result: SearchResult<T>): R =>
    store.push({
      data: result.hits.map(hit => {
        const { id, ...attributes } = hit.document
        return { type, id, attributes }
      }),
    })
}
