---
'@scribe-ts/palette': patch
'@scribe-ts/test-support': patch
---

Accept Switchyard 0.8 and Harnessed 0.11. An app on these versions now gets one copy of each.

- `@scribe-ts/palette` accepts `@switchyard-ts/core` and `@switchyard-ts/ember` at `>=0.5.0 <0.9.0`. Before, it accepted only `0.5.0`.
- `@scribe-ts/test-support` accepts `@harnessed-ts/core`, `@harnessed-ts/dom` and `@harnessed-ts/should` at `^0.10.0 || ^0.11.0`.

The ranges keep the old versions, so an app on Switchyard 0.5 or Harnessed 0.10 continues to work. The code needs no change. The maintainer can change the ranges to accept only the new versions.
