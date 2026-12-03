// The facet list: one value is checked, so the results show only that genre.
import { Search } from '@scribe-ts/ember'
import { books, fakeBooks } from 'test-app/tests/search/books'

const provider = fakeBooks()
const refinements = { genre: ['fantasy'] }

export const story = {
  name: 'Scribe/Search/Facets',
}

export const template = <template>
  <div
    style="background: var(--background); color: var(--foreground); padding: 1rem; max-width: 40rem; display: grid; gap: 1rem"
  >
    <Search @provider={{provider}} @index={{books}} @refinements={{refinements}} as |s|>
      <s.Facets @field="genre" @label="Genre" />
      <s.Results as |hit|><s.Hit>{{hit.document.title}}</s.Hit></s.Results>
    </Search>
  </div>
</template>
