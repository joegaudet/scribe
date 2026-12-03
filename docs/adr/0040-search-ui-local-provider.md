# 0040: The in-browser provider filters, counts, sorts and pages in JavaScript

## Status

Accepted (Search UI track, 2026-12-03).

## Context

`@scribe-ts/local` has two engines: Orama and MiniSearch. MiniSearch has no facets, no sort
and no vector search. Orama has them, but a `where` on a `string` field matches tokens, not
the whole value. So `author eq 'H. G. Wells'` is not exact. Its facet lists and its results
also have a default limit of 10.

## Decision

- The engine does only the text match, the rank, the typo tolerance and (Orama) the vector
  and hybrid search. It gives all matches.
- The provider applies the `Filter` tree, counts the facets over the filtered set, sorts
  (equal values keep the order of the documents) and cuts the page, in JavaScript. Equality
  is exact, as in a keyword field of a hosted engine.
- The provider makes the highlights (`HighlightPart[]`). MiniSearch gives the matched terms
  of each hit. For Orama, a word matches when it starts with a query word, or is one edit
  from it with typo tolerance on.
- Both engines have the provider name `local`.
- Orama gets copies of the documents, because it sets the vectors of its stored documents to
  null.

## Consequences

- Both engines give the same filter, facet, sort and page answers, and pass the same cases.
- The cost of a query is linear in the number of matches. That is correct for an in-browser
  index of some thousand documents. A larger data set needs a hosted engine.
