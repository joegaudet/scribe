// ScribeHarness, the base of the Scribe harnesses, in a real browser. The Vitest tests of
// @scribe-ts/test-support run it on jsdom. This test runs the built package in Chrome.
import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { testId } from '@harnessed-ts/core'
import { ember } from '@harnessed-ts/ember'
import { ScribeHarness } from '@scribe-ts/test-support'

module('Test support | ScribeHarness', function (hooks) {
  setupRenderingTest(hooks)

  test('reads the state and the text of a host', async function () {
    await render(
      <template>
        <output data-test-result-count data-state="ready">3 results</output>
      </template>,
    )
    const count = ScribeHarness.at(ember(), testId('result-count'))
    await count.state.should.equal('ready')
    await count.text.should.equal('3 results')
  })
})
