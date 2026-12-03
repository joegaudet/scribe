// The results: each hit with the highlights of two fields.
import { Search } from '@scribe-ts/ember'
import { books, fakeBooks } from 'test-app/tests/search/books'

const provider = fakeBooks()

export const story = {
  name: 'Scribe/Search/Results',
}

export const template = <template>
  <div
    style="background: var(--background); color: var(--foreground); padding: 1rem; max-width: 40rem; display: grid; gap: 1rem"
  >
    <Search @provider={{provider}} @index={{books}} @q="wells" as |s|>
      <s.Results as |hit|>
        <s.Hit>
          <strong><s.Highlight @hit={{hit}} @field="title" /></strong>
          by
          <s.Highlight @hit={{hit}} @field="author" />
        </s.Hit>
      </s.Results>
    </Search>
  </div>
</template>
