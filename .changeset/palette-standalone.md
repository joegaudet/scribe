---
'@scribe-ts/palette': minor
---

Add the standalone palette for static sites. `@scribe-ts/palette/standalone` (`dist/standalone/palette.js` and `palette.css`) mounts the palette on each `[data-scribe-palette]` element, with no Ember app. `@scribe-ts/palette/build-index` writes the JSON search index from the HTML of the pages.

`CommandPalette` now gives the focus back when it closes, also when a button of the host opened it with `palette.open()`, and when the focus was in a shadow root.

`@label` of `CommandPalette` now also names the input (the default stays "Search commands"). On a static page, the `data-label` and `data-placeholder` attributes of the target set the label and the placeholder. The default label is "Search the guide".
