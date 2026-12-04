// The pages: three books on each page, on page 4 of 8.
import { Search } from '@scribe-ts/ember'
import { books, fakeBooks } from 'test-app/tests/search/books'

const provider = fakeBooks()
const byYear = [{ field: 'year', direction: 'asc' as const }]

export const story = {
  name: 'Scribe/Search/Pagination',
}

export const template = <template>
  <div
    style="background: var(--background); color: var(--foreground); padding: 1rem; max-width: 40rem; display: grid; gap: 1rem"
  >
    <Search
      @provider={{provider}}
      @index={{books}}
      @perPage={{3}}
      @page={{4}}
      @sort={{byYear}}
      as |s|
    >
      <s.Results as |hit|><s.Hit>{{hit.document.title}} ({{hit.document.year}})</s.Hit></s.Results>
      <s.Pagination />
    </Search>
  </div>
</template>
