// The cheatsheet: the keys of the commands that the page allows. The note context adds the
// Page section.
import { Cheatsheet, commandContext } from '@scribe-ts/palette'
import { localCommands } from 'test-app/tests/palette/fixtures'

const commands = localCommands()

export const story = { name: 'Palette/Cheatsheet' }

export const template = <template>
  <div
    style="padding: 1rem; max-width: 24rem; background: var(--background)"
    {{commandContext note="1"}}
  >
    <Cheatsheet @commands={{commands}} />
  </div>
</template>
