// The palette on local commands: the Recent, Page, Go to and App sections, and key labels.
import { CommandPalette, PaletteMachine, Recents } from '@scribe-ts/palette'
import { RunLog, localCommands } from 'test-app/tests/palette/fixtures'

// The setup runs before the render: a render must not change the values that it reads.
const runs = new RunLog()
const recents = new Recents()
recents.add('go.settings')
const palette = new PaletteMachine({ commands: localCommands(runs), recents })
palette.start()
palette.open({ values: { note: '1' }, surfaces: [] })

export const story = { name: 'Palette/Commands' }

export const template = <template>
  <div style="padding: 1rem; background: var(--background); color: var(--foreground)">
    <CommandPalette @palette={{palette}} @inline={{true}} />
    <p>Last runs: {{runs.text}}</p>
  </div>
</template>
