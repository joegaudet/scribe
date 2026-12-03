// @vitest-environment jsdom
import { afterEach, describe, it } from 'vitest'
import userEvent from '@testing-library/user-event'
import { dom as domEnv } from '@harnessed-ts/dom'
import { Harness, testId } from '@harnessed-ts/core'
import '@harnessed-ts/should/register'
import { ScribeHarness } from '../src/index.ts'

/** A harness the way a component milestone writes one: a subclass with its own host. */
@Harness({ host: testId('search-input') })
class InputHarness extends ScribeHarness {}

const dom = () => domEnv({ user: userEvent.setup() })

const show = (html: string) => {
  document.body.innerHTML = html
}

describe('ScribeHarness', () => {
  afterEach(() => show(''))

  it('reads the state and the text of the host of a subclass', async () => {
    show('<div data-testid="search-input" data-state="loading"> Searching… </div>')
    const input = new InputHarness(dom())
    await input.state.should.equal('loading')
    await input.text.should.equal('Searching…')
  })

  it('gives null for a host with no state', async () => {
    show('<div data-testid="search-input">Idle</div>')
    await new InputHarness(dom()).state.should.be.null()
  })

  it('reads any host with `at`, and is absent when the host is not there', async () => {
    show('<output data-testid="result-count" data-state="ready">3 results</output>')
    const count = ScribeHarness.at(dom(), testId('result-count'))
    await count.state.should.equal('ready')
    await ScribeHarness.at(dom(), testId('palette')).should.be.absent()
  })

  it('finds its own host by default', async () => {
    show('<div data-testid="scribe" data-state="ready">Scribe</div>')
    await new ScribeHarness(dom()).state.should.equal('ready')
  })
})
