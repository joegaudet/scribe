// The history panel: a local entry and a server entry in one order, newest first.
import { HistoryPanel, UndoStack } from '@scribe-ts/palette'
import { notesServer } from 'test-app/tests/palette/fixtures'

const G1 = '00000000-0000-4000-8000-0000000000b1'
const G2 = '00000000-0000-4000-8000-0000000000b2'

const undo = new UndoStack({ client: notesServer().client })
undo.push({ title: 'Toggle the theme', group: G1, local: { undo: () => undefined } })
undo.push({ title: 'Rename the note', group: G2, server: { scope: 'notes:1', group: G2, seq: 1 } })

export const story = { name: 'Palette/History' }

export const template = <template>
  <div style="padding: 1rem; max-width: 24rem; background: var(--background)">
    <HistoryPanel @undo={{undo}} />
  </div>
</template>
