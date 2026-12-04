import { Harness, role, testId } from '@harnessed-ts/core'
import { ScribeHarness } from '../../scribe-harness'

/** `<s.Pagination>`: the page buttons. It is absent with one page or none. */
@Harness({ host: testId('scribe-search-pagination') })
export class SearchPaginationHarness extends ScribeHarness {
  /** The number of each page button, and `…` for a gap, in order. */
  async pages(): Promise<string[]> {
    const items = this.elementBy(role('listitem'))
    const texts = (await items.texts()).map(text => text.trim())
    // The first and the last items are the previous and next buttons.
    return texts.slice(1, -1).map(text => (/^\d+$/.test(text) ? text : '…'))
  }

  /** The current page. */
  async current(): Promise<number | null> {
    const pages = this.elementBy(role('button', { name: /^Page \d+$/ }))
    const current = await pages.filter(
      async page => (await page.attribute('aria-current')) === 'page',
    )
    return current[0] ? Number((await current[0].text()).trim()) : null
  }

  async goTo(page: number): Promise<void> {
    await this.elementBy(role('button', { name: `Page ${page}` })).click()
  }

  async next(): Promise<void> {
    await this.elementBy(role('button', { name: /next/i })).click()
  }

  async previous(): Promise<void> {
    await this.elementBy(role('button', { name: /previous/i })).click()
  }

  async canGoNext(): Promise<boolean> {
    const next = this.elementBy(role('button', { name: /next/i }))
    return (await next.attribute('aria-disabled')) !== 'true'
  }

  async canGoPrevious(): Promise<boolean> {
    const previous = this.elementBy(role('button', { name: /previous/i }))
    return (await previous.attribute('aria-disabled')) !== 'true'
  }
}
