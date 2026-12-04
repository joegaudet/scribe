// The empty state: no book matches the query.
import { Search } from '@scribe-ts/ember'
import { books, fakeBooks } from 'test-app/tests/search/books'

const provider = fakeBooks()

export const story = {
  name: 'Scribe/Search/Empty',
}

export const template = <template>
  <div
    style="background: var(--background); color: var(--foreground); padding: 1rem; max-width: 40rem; display: grid; gap: 1rem"
  >
    <Search @provider={{provider}} @index={{books}} @q="xylophonequartz" as |s|>
      <s.Input />
      <s.Empty />
    </Search>
  </div>
</template>
