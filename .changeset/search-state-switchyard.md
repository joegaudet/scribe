---
'@scribe-ts/ember': patch
---

`SearchState` keeps its status in a Switchyard machine. The public API does not change: `status` is still `'loading'`, `'ready'` or `'error'`, and `isLoading` is still a boolean.

- The new `machine` property of `SearchState` is a `SearchMachine`. Its states are `SearchPhase.Loading`, `SearchPhase.Ready` and `SearchPhase.Error`.
- `@scribe-ts/ember` now depends on `@switchyard-ts/core` and `@switchyard-ts/ember` (`>=0.5.0 <0.9.0`), the same range as `@scribe-ts/palette`. Switchyard does not depend on Scribe, so this makes no cycle.
- `isLoading` is now a getter. Code that wrote to it must call `retry()` or `setQuery()` instead.
