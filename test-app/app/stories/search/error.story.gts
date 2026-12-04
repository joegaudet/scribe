// The error state: the provider refuses the key. "Try again" runs the search again.
import { SearchError } from '@scribe-ts/core'
import { Search } from '@scribe-ts/ember'
import { books, fakeBooks } from 'test-app/tests/search/books'

const provider = fakeBooks({
  failures: [new SearchError('auth', 'Bad key', { provider: 'fake', status: 401 })],
})

export const story = {
  name: 'Scribe/Search/Error',
}

export const template = <template>
  <div
    style="background: var(--background); color: var(--foreground); padding: 1rem; max-width: 40rem; display: grid; gap: 1rem"
  >
    <Search @provider={{provider}} @index={{books}} @perPage={{3}} as |s|>
      <s.Error />
      <s.Results as |hit|><s.Hit>{{hit.document.title}}</s.Hit></s.Results>
    </Search>
  </div>
</template>
