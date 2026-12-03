# The URL and the store

## Query params

`searchQueryParams()` links the query, the page and the facet refinements to three query
params: `q`, `page` and `refine`. A default value is not in the URL.

```ts
import Controller from '@ember/controller'
import { tracked } from '@glimmer/tracking'
import { searchQueryParams, type SearchParams } from '@scribe-ts/ember'

const params = searchQueryParams<'genre'>()

export default class BooksController extends Controller {
  queryParams = [...params.keys]
  @tracked q: string | null = null
  @tracked page: number | null = null
  @tracked refine: string | null = null

  get search() {
    return params.parse(this)
  }

  update = (state: SearchParams<'genre'>) => Object.assign(this, params.serialize(state))
}
```

Give `this.search.q`, `this.search.page` and `this.search.refinements` to `@q`, `@page` and
`@refinements` of `<Search>`, and give `this.update` to `@onChange`.

## The WarpDrive store

`pushHits(store, type)` gives a function for `@onResult`. It pushes each hit into the store as
a JSON:API resource. The store is any object with a `push()` method, so WarpDrive is not a
dependency.

```gts
<Search @provider={{scribe.books}} @index={{books}} @onResult={{pushHits this.store "book"}} as |s|>
  ...
</Search>
```

## No markup

`searchResource(this, { provider, index })` gives the state of `<Search>` with no markup. It
stops when `this` is destroyed.
