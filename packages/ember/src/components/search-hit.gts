import type { TOC } from '@ember/component/template-only'

export interface SearchHitSignature {
  Blocks: { default: [] }
  Element: HTMLLIElement
}

/** One hit in `<s.Results>`: a list item with a border below it. */
const SearchHit: TOC<SearchHitSignature> = <template>
  <li
    data-test-scribe-search-hit
    style='padding: 0.5rem 0.75rem; border-bottom: 1px solid var(--border); color: var(--foreground)'
    ...attributes
  >
    {{yield}}
  </li>
</template>

export default SearchHit
