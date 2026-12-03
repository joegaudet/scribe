# 0007: The palette design, from Casefleet

## Status

Proposed (plan, 2026-12-03). M3 confirms it.

## Context

The user asked to copy the design of the Casefleet command palette. Casefleet is a private
product repo, and Scribe is open source.

## Decision

- Scribe copies the design. It copies no source code and no Casefleet domain names.
- The palette is a Switchyard statechart with these states: Closed, Commands, Loading,
  Ready, LoadingMore, Running. In Running, only Escape works.
- Sections have a rank: Recent, Page, Go to, Search, App. The host can add sections and
  give them a rank. A command that only goes to a page belongs to Go to.
- A command can have steps. Each step has options, in pages, from a search provider, from
  the server, or from a function. The preview pane shows the active option.
- The cheatsheet shows the keys of the current page.
- The fuzzy scorer is built in. Recents and aliases raise the score.

## Consequences

- The Casefleet palette can move to Scribe later. That is not part of this plan.
