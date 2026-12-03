// The whole search box: input, facets, results with highlights, pages, empty and error.
import { Search } from '@scribe-ts/ember'
import { books, fakeBooks } from 'test-app/tests/search/books'

const provider = fakeBooks()

export const story = {
  name: 'Scribe/Search/Search',
}

export const template = <template>
  <div
    style="background: var(--background); color: var(--foreground); padding: 1rem; max-width: 40rem; display: grid; gap: 1rem"
  >
    <Search @provider={{provider}} @index={{books}} @perPage={{5}} as |s|>
      <s.Input placeholder="Search books" />
      <div style="display: grid; grid-template-columns: 12rem 1fr; gap: 1rem; margin-top: 1rem">
        <s.Facets @field="genre" @label="Genre" />
        <div>
          <s.Error />
          <s.Empty />
          <s.Results as |hit|>
            <s.Hit>
              <strong><s.Highlight @hit={{hit}} @field="title" /></strong>
              <div style="color: var(--muted-foreground)">
                <s.Highlight @hit={{hit}} @field="author" />,
                {{hit.document.year}}
              </div>
            </s.Hit>
          </s.Results>
          <s.Pagination />
        </div>
      </div>
    </Search>
  </div>
</template>
