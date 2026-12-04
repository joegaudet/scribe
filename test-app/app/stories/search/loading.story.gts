// A slow provider: the results keep the last hits, dimmed, while the next request runs. The
// story test waits for the request, so it audits the final state.
import { Search } from '@scribe-ts/ember'
import { books, fakeBooks } from 'test-app/tests/search/books'

const provider = fakeBooks({ delay: 800 })

export const story = {
  name: 'Scribe/Search/Loading',
}

export const template = <template>
  <div
    style="background: var(--background); color: var(--foreground); padding: 1rem; max-width: 40rem; display: grid; gap: 1rem"
  >
    <Search @provider={{provider}} @index={{books}} @perPage={{4}} as |s|>
      <s.Input placeholder="Type: each search takes 800 ms" />
      <p style="margin: 0">State: {{s.state.status}}</p>
      <s.Results as |hit|><s.Hit>{{hit.document.title}}</s.Hit></s.Results>
    </Search>
  </div>
</template>
