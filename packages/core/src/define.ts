import type { Doc, SearchProvider } from './types'

/**
 * The schema of an index. It gives the hit type (`Hit<T>`) and the facet names to the
 * components, so a misspelled facet is a type error.
 */
export interface IndexSchema<T extends Doc = Doc, F extends keyof T & string = keyof T & string> {
  readonly name: string
  /** The fields to search, in order of weight. */
  readonly searchable: readonly (keyof T & string)[]
  readonly facets: readonly F[]
  readonly sortable: readonly (keyof T & string)[]
  /** The field with the vector, for vector and hybrid search. */
  readonly vector?: keyof T & string
  /** Only for the types. It is always undefined at run time. */
  readonly __doc?: T
}

/**
 * Defines an index schema. The document type comes from the type parameter:
 *
 *   const books = defineIndex<Book>()({ name: 'books', searchable: ['title'], facets: ['genre'] })
 *
 * The two calls let TypeScript infer the facet names while the document type is explicit.
 */
export function defineIndex<T extends Doc>() {
  return <F extends keyof T & string = never>(schema: {
    name: string
    searchable: readonly (keyof T & string)[]
    facets?: readonly F[]
    sortable?: readonly (keyof T & string)[]
    vector?: keyof T & string
  }): IndexSchema<T, F> =>
    Object.freeze({
      name: schema.name,
      searchable: Object.freeze([...schema.searchable]),
      facets: Object.freeze([...(schema.facets ?? [])]),
      sortable: Object.freeze([...(schema.sortable ?? [])]),
      ...(schema.vector === undefined ? {} : { vector: schema.vector }),
    })
}

/** The providers of an application, by a name that the application chooses. */
export type ScribeConfig = Record<string, SearchProvider>

/**
 * Gives the providers of an application as one plain object, for the application to import.
 * No Ember service is necessary: a test passes a fake provider in the same place.
 *
 *   export const scribe = defineScribe({ books: typesense({ ... }), docs: local({ ... }) })
 */
export function defineScribe<C extends ScribeConfig>(config: C): Readonly<C> {
  for (const [key, provider] of Object.entries(config)) {
    if (
      !provider ||
      typeof provider.search !== 'function' ||
      typeof provider.multiSearch !== 'function'
    )
      throw new TypeError(`defineScribe: "${key}" is not a search provider.`)
  }
  return Object.freeze({ ...config })
}
