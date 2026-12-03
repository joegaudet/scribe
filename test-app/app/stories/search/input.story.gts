// The search box with a typed query, and its highlighted hits.
import { Search } from '@scribe-ts/ember'
import { books, fakeBooks } from 'test-app/tests/search/books'

const provider = fakeBooks()

export const story = {
  name: 'Scribe/Search/Input',
}

export const template = <template>
  <div
    style="background: var(--background); color: var(--foreground); padding: 1rem; max-width: 40rem; display: grid; gap: 1rem"
  >
    <Search @provider={{provider}} @index={{books}} @q="the war" @perPage={{3}} as |s|>
      <s.Input @label="Search books" placeholder="Title or author" />
      <s.Results as |hit|>
        <s.Hit><s.Highlight @hit={{hit}} @field="title" /></s.Hit>
      </s.Results>
    </Search>
  </div>
</template>
