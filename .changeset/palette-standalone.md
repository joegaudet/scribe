---
'@scribe-ts/palette': minor
---

Add the standalone palette for static sites. `@scribe-ts/palette/standalone` (`dist/standalone/palette.js` and `palette.css`) mounts the palette on each `[data-scribe-palette]` element, with no Ember app. `@scribe-ts/palette/build-index` writes the JSON search index from the HTML of the pages.

`CommandPalette` now gives the focus back when it closes, also when a button of the host opened it with `palette.open()`, and when the focus was in a shadow root.
