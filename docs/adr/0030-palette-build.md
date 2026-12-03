# 0030: How the palette track built the palette and the command client

## Status

Accepted (Palette track, 2026-12-03). It adds detail to ADR 0007, 0008, 0010 and 0013. It does
not change them.

## Decisions

### The command client

- `createCommandsClient({ baseUrl, fetch, headers, backoff, sleep })` is a plain object with
  `catalog`, `options`, `more`, `run`, `job`, `wait`, `history`, `moreHistory`, `findEntry`,
  `undo` and `redo`. An error answer throws `CommandError` with `status`, `errors`, `code` and
  `stale`.
- `wait()` polls a job. The wait starts at 250 ms and doubles to 5 s. An abort signal stops it.
- `run()` sends a new `X-Command-Client-Id` for each call, so a retry of one call is safe.
- The protocol gives no history entry id in a run. `findEntry(scope, { group, seq })` reads the
  history of the scope and finds the entry of the group, or the entry with that `seq`.
- `CommandSession` adds the four command headers to the writes of the host (not to reads) while
  `session.run()` runs. `session.wrap(fetch)` and `session.handler` (the shape of a WarpDrive
  handler, typed by shape) use it. One command runs at a time.

### The palette

- `PaletteMachine` is a Switchyard machine with the six states of ADR 0007. The view calls plain
  methods (`type`, `choose`, `pick`, `enter`, `move`, `more`, `escape`). Each method sends only
  the events that the current state handles. So in Running only Escape has an effect.
- Escape goes one step back: the previous step, then the command list, then Closed. In
  Running, Escape closes the palette and stops the polls. The run itself continues. `close()`
  (the backdrop, the open key) does nothing in Running.
- With `config.session` (a `CommandSession`), each run goes through `session.run()`, so the
  writes of the host carry the command headers. The scope comes from `config.scope`, or from
  `server.scope`.
- The palette is not an Ember service. The host makes a `PaletteMachine` and gives it to
  `<CommandPalette @palette>`. The host owns the machine: the component starts it, and does
  not stop it. Tests and stories do the same with the fakes.
- Sections: Recent (only with an empty query), Page (a command with needs), Go to, Search (the
  hits of `config.search`), App. A command sets `section` to use another section. The host
  adds sections, or changes a built-in title or rank, with `config.sections`.
- `{{commandContext}}` (the `{{command-context}}` of ADR 0008) adds values to a registry of the
  page while its element is in the DOM. Inner values win. An element with `surface="…"` gives
  its values and its surface only while it holds the focus.
- Key rules: a key in a field belongs to the field unless `inFields`; a `surface` command needs
  its surface; the command that needs the most context keys wins; on a tie, the first command
  wins. Labels show ⌃⌥⇧⌘ on macOS and Ctrl, Alt, Shift elsewhere. `Mod+K` opens the palette.
- The scorer is new code (the idea of `command-score`). An alias match counts 0.95 of a title
  match. A recent command gets 0.25 more.
- Server commands: the palette loads the catalog with `filter[context]` each time it opens.
  The steps come from the server steps, then from the required arguments of the JSON Schema
  (typed text, or the values of an `enum`). The keys of a server command work after the first
  catalog load.
- Undo: a local command gives `undo()`. A server command that is `undoable` and returns
  `X-Command-Seq` goes on the stack as a server part, when the host gives `server.scope`. Parts
  with the same group are one entry. The server undoes a whole group, so the stack keeps one
  server part for each group.
- The refusal UI shows `stale` (with the actor), `not-writable` and a failed local undo.

### Components and styles

- The palette draws its own combobox and listbox (the WAI-ARIA combobox pattern), and uses
  Joinery `Kbd`, `Badge`, `Button`, `Alert`, `Progress` and `Spinner`. Reason: Joinery
  `Command` filters and ranks its items itself, and the palette has its own scorer, steps and
  pages.
- `palette.css` uses only Joinery tokens. The Rollup build keeps the CSS import
  (`keepAssets`), and the app bundles it.
- `@inline={{true}}` shows the palette in the page flow, for stories and docs.

## Consequences

- Hosts that want the palette everywhere render one `<CommandPalette>` in the application
  template.
- The contract gaps that this track found are in its report to the integration session.
