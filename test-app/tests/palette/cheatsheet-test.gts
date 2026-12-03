import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { Cheatsheet, commandContext } from '@scribe-ts/palette'
import { CheatsheetHarness } from '@scribe-ts/test-support'
import { localCommands } from './fixtures.ts'

module('Palette | Cheatsheet', function (hooks) {
  setupRenderingTest(hooks)

  test('shows the keys of the commands of the page, by section', async function () {
    const commands = localCommands()
    await render(<template><Cheatsheet @commands={{commands}} @mac={{false}} /></template>)
    const h = new CheatsheetHarness(ember())
    await h.sections.should.eql(['Go to', 'App'])
    await h.shortcuts.should.eql(['Go to settings: Ctrl Shift S', 'Toggle the theme: Ctrl J'])
  })

  test('adds the commands that the context of the page allows', async function () {
    const commands = localCommands()
    await render(
      <template>
        <div {{commandContext note="1"}}></div>
        <Cheatsheet @commands={{commands}} @mac={{true}} />
      </template>,
    )
    const h = new CheatsheetHarness(ember())
    await h.sections.should.eql(['Page', 'Go to', 'App'])
    await h.shortcuts.should.include('Pin the note: ⌘ P')
  })
})
