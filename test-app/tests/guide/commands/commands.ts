// Copied from the guide page docs-app/app/templates/palette/commands.md so that the sample runs. Keep the two the same.
import { defineCommand } from '@scribe-ts/palette'

// The host objects that the guide sample calls. They are not part of the sample.
const notes = { pin: (_id?: string) => undefined, unpin: (_id?: string) => undefined }

export const pin = defineCommand({
  id: 'note.pin',
  title: 'Pin the note',
  aliases: ['favorite'],
  keys: ['Mod+P'],
  needs: ['note'],
  run: ({ context }) => notes.pin(context['note']),
  undo: (_result, { context }) => notes.unpin(context['note']),
})
