// Copied from the guide page docs-app/app/templates/palette/steps-and-preview.md so that the sample runs. Keep the two the same.
import { defineCommand, type OptionLoader } from '@scribe-ts/palette'

// The host objects that the guide sample calls. They are not part of the sample.
const labels = { setColor: (_color: unknown) => undefined }

const COLORS = [
  { name: 'Amber', hex: '#ffbf00' },
  { name: 'Blue', hex: '#0000ff' },
  { name: 'Coral', hex: '#ff7f50' },
  { name: 'Denim', hex: '#1560bd' },
]

// Two colors on each page. The cursor is the index of the first color of the page.
const colors: OptionLoader = async (q, { cursor }) => {
  const all = COLORS.filter(color => color.name.toLowerCase().includes(q.toLowerCase()))
  const start = Number(cursor ?? 0)
  return {
    options: all.slice(start, start + 2).map(color => ({
      label: color.name,
      value: color.name.toLowerCase(),
      kind: 'Color',
      preview: { name: color.name, hex: color.hex },
    })),
    next: start + 2 < all.length ? String(start + 2) : null,
  }
}

export const paint = defineCommand({
  id: 'label.color',
  title: 'Choose a label color',
  aliases: ['paint'],
  steps: [{ name: 'color', title: 'Choose a color', options: colors, preview: true }],
  run: ({ args }) => labels.setColor(args['color']),
})
