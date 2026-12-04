// Copied from the guide page docs-app/app/templates/palette/commands.md so that the sample runs. Keep the two the same.
import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render, settled } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { CommandPalette, PaletteMachine } from '@scribe-ts/palette'
import { PaletteHarness } from '@scribe-ts/test-support'
import { pin } from './commands.ts'

module('Commands', function (hooks) {
  setupRenderingTest(hooks)

  test('a command that needs a note shows only with a note', async function () {
    const palette = new PaletteMachine({ commands: [pin] })
    await render(<template><CommandPalette @palette={{palette}} /></template>)
    const h = new PaletteHarness(ember())
    palette.open()
    await settled()
    await h.labels.should.eql([])
    palette.close()
    palette.open({ values: { note: '1' }, surfaces: [] })
    await settled()
    await h.sections.should.eql(['Page'])
    await h.labels.should.eql(['Pin the note'])
  })
})
