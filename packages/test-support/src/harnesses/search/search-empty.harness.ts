import { Harness, testId } from '@harnessed-ts/core'
import { ScribeHarness } from '../../scribe-harness'

/** `<s.Empty>`: it shows when the last search found nothing. `text()` reads it. */
@Harness({ host: testId('scribe-search-empty') })
export class SearchEmptyHarness extends ScribeHarness {}
