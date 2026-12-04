// Copied from the guide page docs-app/app/templates/getting-started/quick-start.md so that the sample runs. Keep the two the same.
import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { Search } from '@scribe-ts/ember'
import { CommandPalette, PaletteMachine, defineCommand } from '@scribe-ts/palette'
import { FakeSearchProvider, PaletteHarness, SearchHarness } from '@scribe-ts/test-support'
import { BOOKS, books } from './scribe.ts'

module('Quick start', function (hooks) {
  setupRenderingTest(hooks)

  test('the search box finds a book', async function () {
    const provider = new FakeSearchProvider({
      books: { schema: books, docs: BOOKS },
    })
    await render(
      <template>
        <Search @provider={{provider}} @index={{books}} as |s|>
          <s.Input />
          <s.Results as |hit|><s.Hit><s.Highlight @hit={{hit}} @field="title" /></s.Hit></s.Results>
        </Search>
      </template>,
    )
    const search = new SearchHarness(ember())
    await search.input.type('Earthsea')
    await search.results.texts.should.eql(['A Wizard of Earthsea'])
  })

  test('the palette finds a command', async function () {
    const hello = defineCommand({ id: 'hello', title: 'Say hello', run: () => 'hello' })
    const palette = new PaletteMachine({ commands: [hello] })
    await render(<template><CommandPalette @palette={{palette}} /></template>)
    palette.open()
    const h = new PaletteHarness(ember())
    await h.type('hel')
    await h.labels.should.eql(['Say hello'])
  })
})
