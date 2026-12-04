import { Harness, role, testId } from '@harnessed-ts/core'
import { ScribeHarness } from '../../scribe-harness'

/** The preview pane of a step: the fields of the active option. */
@Harness({ host: testId('scribe-preview') })
export class PreviewPaneHarness extends ScribeHarness {
  /** Each field as `name: value`, in order. */
  async fields(): Promise<string[]> {
    const names = await this.elementBy(role('term')).texts()
    const values = await this.elementBy(role('definition')).texts()
    return names.map((name, index) => `${name.trim()}: ${(values[index] ?? '').trim()}`)
  }
}
