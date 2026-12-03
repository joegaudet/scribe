// Copied from the guide page docs-app/app/templates/palette/steps-and-preview.md so that the sample runs. Keep the two the same.
import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { CommandPalette, PaletteMachine } from '@scribe-ts/palette'
import { PaletteHarness } from '@scribe-ts/test-support'
import { paint } from './commands.ts'

module('Steps', function (hooks) {
  setupRenderingTest(hooks)

  test('a step shows pages of options and a preview', async function () {
    const palette = new PaletteMachine({ commands: [paint] })
    await render(<template><CommandPalette @palette={{palette}} /></template>)
    palette.open()
    const h = new PaletteHarness(ember())
    await h.choose('Choose a label color')
    await h.state.should.equal('ready')
    await h.stepTitle.should.equal('Choose a label color › Choose a color')
    await h.labels.should.eql(['Amber', 'Blue'])
    await h.preview.fields.should.eql(['name: Amber', 'hex: #ffbf00'])
    await h.press('ArrowDown')
    await h.preview.fields.should.eql(['name: Blue', 'hex: #0000ff'])
    await h.showMore()
    await h.labels.should.eql(['Amber', 'Blue', 'Coral', 'Denim'])
  })

  test('Escape goes back to the command list', async function () {
    const palette = new PaletteMachine({ commands: [paint] })
    await render(<template><CommandPalette @palette={{palette}} /></template>)
    palette.open()
    const h = new PaletteHarness(ember())
    await h.choose('Choose a label color')
    await h.press('Escape')
    await h.state.should.equal('commands')
    await h.press('Escape')
    await h.should.be.absent()
  })
})
