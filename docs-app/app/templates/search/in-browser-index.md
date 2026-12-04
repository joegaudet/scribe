# The in-browser index

`@scribe-ts/local` keeps the documents in the browser, so it needs no server. Use it for a small
data set, for example the pages of a guide or a list of commands.

```ts
import { defineScribe } from '@scribe-ts/core'
import { local } from '@scribe-ts/local'

export const scribe = defineScribe({
  books: local({ engine: 'orama', indexes: { books: { schema: books, docs: BOOKS } } }),
})
```

## The engines

Select the engine with the `engine` option.

| Feature                                  | `orama` | `minisearch` |
| ---------------------------------------- | ------- | ------------ |
| Typed words, typo tolerance, highlights  | yes     | yes          |
| Filters, facets, sort and pages          | yes     | yes          |
| Vector search                            | yes     | no           |
| Hybrid search (typed words and a vector) | yes     | no           |

For vector search, name the vector field in the schema (`vector: 'embedding'`). Give the query
vector in `semantic.vector`, or give an `embed` function to the provider. Scribe ships no
model.
