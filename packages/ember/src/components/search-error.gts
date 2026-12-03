import Component from '@glimmer/component'
import { on } from '@ember/modifier'
import { Alert, Button } from '@ember-joinery/ember'
import type { SearchState } from '../search-state.ts'
import { ERROR_MESSAGES } from './messages.ts'

export interface SearchErrorSignature {
  Args: { state: Pick<SearchState, 'error' | 'retry'> }
  /** Optional: your own content in place of the message. It gets the error. */
  Blocks: { default: [error: NonNullable<SearchState['error']>] }
  Element: HTMLElement
}

/**
 * A Joinery `Alert` that shows when the last search failed: a message for the kind of error,
 * and a button that runs the search again.
 */
export default class SearchError extends Component<SearchErrorSignature> {
  get message(): string {
    const kind = this.args.state.error?.kind
    return kind ? ERROR_MESSAGES[kind] : ''
  }

  <template>
    {{#if @state.error}}
      <Alert
        @variant='destructive'
        data-test-scribe-search-error={{@state.error.kind}}
        ...attributes
        as |a|
      >
        {{#if (has-block)}}
          {{yield @state.error}}
        {{else}}
          <a.Title>{{this.message}}</a.Title>
        {{/if}}
        <a.Action>
          <Button @size='sm' @variant='outline' type='button' {{on 'click' @state.retry}}>
            Try again
          </Button>
        </a.Action>
      </Alert>
    {{/if}}
  </template>
}
