import Component from '@glimmer/component'
import type { Doc, HighlightPart, Hit } from '@scribe-ts/core'

export interface SearchHighlightSignature<T extends Doc> {
  Args: {
    hit: Hit<T>
    field: keyof T & string
  }
  Element: HTMLSpanElement
}

/**
 * The text of one field of a hit, with each matched word in a `<mark>`. A field with no
 * highlight shows its plain text.
 */
export default class SearchHighlight<T extends Doc> extends Component<SearchHighlightSignature<T>> {
  get parts(): HighlightPart[] {
    const { hit, field } = this.args
    const value = hit.document[field]
    return hit.highlights[field] ?? [{ text: value == null ? '' : String(value), match: false }]
  }

  <template>
    <span data-test-scribe-search-highlight data-field={{@field}} ...attributes>
      {{~#each this.parts as |part|~}}
        {{~#if part.match~}}
          <mark
            data-test-scribe-search-mark
            style='background: var(--accent); color: var(--accent-foreground); font-weight: 600; border-radius: 2px'
          >{{part.text}}</mark>
        {{~else~}}
          {{part.text}}
        {{~/if~}}
      {{~/each~}}
    </span>
  </template>
}
