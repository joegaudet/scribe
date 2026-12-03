import { ChildHarness, Harness, role, testId } from '@harnessed-ts/core'
import { ScribeHarness } from '../../scribe-harness'
import { MenuItemHarness } from './menu-item'
import { PreviewPaneHarness } from './preview-pane'

/**
 * The command palette. It is absent while it is closed: `await palette.should.be.absent()`.
 * Its `data-state` is the state of the statechart (`commands`, `ready`, `running`, …).
 */
@Harness({ host: testId('scribe-palette') })
export class PaletteHarness extends ScribeHarness {
  @ChildHarness(PreviewPaneHarness) accessor preview!: PreviewPaneHarness

  private get input() {
    return this.elementBy(role('combobox'))
  }

  /** Types the text in the palette input, as a person does. */
  async type(text: string): Promise<void> {
    await this.input.fill(text)
  }

  /** The text in the input. */
  async query(): Promise<string> {
    return this.input.inputValue()
  }

  /** Presses a key in the input: `ArrowDown`, `ArrowUp`, `Enter` or `Escape`. */
  async press(key: string): Promise<void> {
    await this.input.press(key)
  }

  /** The section titles, in order. */
  async sections(): Promise<string[]> {
    const titles = this.elementBy(testId('scribe-section-title'))
    if ((await titles.count()) === 0) return []
    return (await titles.texts()).map(text => text.trim())
  }

  /** Each item of the list, as a harness. */
  async items(): Promise<MenuItemHarness[]> {
    return this.childHarness(MenuItemHarness).all()
  }

  /** The labels of the items, in order. */
  async labels(): Promise<string[]> {
    const items = this.childHarness(MenuItemHarness)
    if ((await items.count()) === 0) return []
    return items.map(item => item.label())
  }

  /** The label of the active item, or null. */
  async activeItem(): Promise<string | null> {
    const active = await this.childHarness(MenuItemHarness).filter(item => item.isActive())
    return active[0] ? active[0].label() : null
  }

  /** Clicks the item with this label. */
  async choose(label: string): Promise<void> {
    const [item] = await this.childHarness(MenuItemHarness).filter(
      async candidate => (await candidate.label()) === label,
    )
    if (!item) throw new Error(`The palette has no item "${label}".`)
    await item.choose()
  }

  /** The title of the current step, or null in the command list. */
  async stepTitle(): Promise<string | null> {
    const step = this.elementBy(testId('scribe-palette-step'))
    return (await step.count()) > 0 ? (await step.text()).replace(/\s+/g, ' ').trim() : null
  }

  /** The text of the error, or null. */
  async error(): Promise<string | null> {
    const alert = this.elementBy(role('alert'))
    return (await alert.count()) > 0 ? (await alert.text()).trim() : null
  }

  /** The text of the run row (the command that runs and its progress), or null. */
  async running(): Promise<string | null> {
    const row = this.elementBy(testId('scribe-palette-running'))
    return (await row.count()) > 0 ? (await row.text()).replace(/\s+/g, ' ').trim() : null
  }

  /** The text of the empty state, or null. */
  async empty(): Promise<string | null> {
    const empty = this.elementBy(testId('scribe-palette-empty'))
    return (await empty.count()) > 0 ? (await empty.text()).trim() : null
  }

  /** Loads the next page of options. */
  async showMore(): Promise<void> {
    await this.elementBy(role('button', { name: 'Show more' })).click()
  }
}
