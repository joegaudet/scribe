---
'@scribe-ts/ember': patch
'@scribe-ts/palette': patch
'@scribe-ts/test-support': patch
---

Show the built-in strings through a msgid translator.

- Each string that the components show is now in `messages`, in the msgid shape (`id`, `message`). The packages export it from the root and from `./messages`.
- When the app registers a translator as `translator:main`, the components show its text. Without a translator, they show English, as before.
- `refusalText` takes an optional translate function as its second argument.
- The packages follow the msgid contract: they declare the `Message` and `Translator` types and format English themselves. They have no runtime dependency on `msgid`.
- `@scribe-ts/test-support` has a `StringsHarness` that finds built-in strings that did not go through the msgid pseudo-locale translator.
