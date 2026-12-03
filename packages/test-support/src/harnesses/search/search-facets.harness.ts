import { Harness, createQuery, role, testId } from '@harnessed-ts/core'
import type { EnvConfig, Query, Selector } from '@harnessed-ts/core'
import { ScribeHarness } from '../../scribe-harness'

/** `<s.Facets>`: the values of one facet, each with a count and a checkbox. */
@Harness({ host: testId('scribe-search-facets') })
export class SearchFacetsHarness extends ScribeHarness {
  /** The facet list with this legend. */
  static named(env: EnvConfig, legend: string | RegExp, parentScope: readonly Selector[] = []) {
    return SearchFacetsHarness.at(env, role('group', { name: legend }), parentScope)
  }

  #checkbox(value: string): Query {
    return createQuery(this._env, this._scope, role('checkbox', { name: labelOf(value) }))
  }

  /** The text of each value, with its count: `fantasy (3)`. */
  async values(): Promise<string[]> {
    const rows = this.elementBy(testId('scribe-search-facet'))
    if ((await rows.count()) === 0) return []
    return (await rows.texts()).map(text => text.replace(/\s+/g, ' ').trim())
  }

  /** Checks or unchecks the value. */
  async toggle(value: string): Promise<void> {
    await this.#checkbox(value).click()
  }

  async isChecked(value: string): Promise<boolean> {
    return (await this.#checkbox(value).attribute('aria-checked')) === 'true'
  }
}

/** The accessible name of a value: the value, then its count. */
const labelOf = (value: string) =>
  new RegExp(`^\\s*${value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\(\\d+\\)\\s*$`)
