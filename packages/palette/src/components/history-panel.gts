import Component from '@glimmer/component'
import { on } from '@ember/modifier'
import { waitForPromise } from '@ember/test-waiters'
import { Alert, Badge, Button } from '@ember-joinery/ember'
import type { Refusal, UndoEntry, UndoStack } from '../undo-stack.ts'

export interface HistoryPanelSignature {
  Args: {
    undo: UndoStack
  }
  Element: HTMLElement
}

/** The text of an undo refusal (ADR 0010). */
export function refusalText(refusal: Refusal): string {
  if (refusal.reason === 'stale')
    return refusal.actor
      ? `Cannot undo "${refusal.title}". ${refusal.actor} changed a record after it. Undo their change first.`
      : `Cannot undo "${refusal.title}". A record changed after it.`
  if (refusal.reason === 'not-writable')
    return `Cannot undo "${refusal.title}" now. Somebody undid it already, or the server does not allow it.`
  return `Cannot undo "${refusal.title}": ${refusal.message}`
}

/**
 * The history panel: the entries of the undo stack, newest first, with Undo and Redo, and the
 * refusal UI when the server or a local command refuses an undo.
 */
export default class HistoryPanel extends Component<HistoryPanelSignature> {
  get stack(): UndoStack {
    return this.args.undo
  }

  get refusal(): string | null {
    return this.stack.refusal ? refusalText(this.stack.refusal) : null
  }

  undone = (entry: UndoEntry) => (entry.undone ? 'true' : 'false')

  undo = () => void waitForPromise(this.stack.undo())
  redo = () => void waitForPromise(this.stack.redo())
  dismiss = () => this.stack.dismiss()

  <template>
    <section class='scribe-history' aria-label='History' data-test-scribe-history ...attributes>
      <div class='scribe-history-actions'>
        <Button
          @variant='outline'
          @size='sm'
          disabled={{if this.stack.canUndo this.stack.busy true}}
          {{on 'click' this.undo}}
        >Undo</Button>
        <Button
          @variant='outline'
          @size='sm'
          disabled={{if this.stack.canRedo this.stack.busy true}}
          {{on 'click' this.redo}}
        >Redo</Button>
      </div>
      {{#if this.refusal}}
        <Alert class='scribe-history-refusal' as |a|>
          <a.Description>{{this.refusal}}</a.Description>
          <a.Action><Button
              @variant='ghost'
              @size='sm'
              {{on 'click' this.dismiss}}
            >Dismiss</Button></a.Action>
        </Alert>
      {{/if}}
      <ol class='scribe-history-list'>
        {{#each this.stack.entries as |entry|}}
          <li
            class='scribe-history-entry'
            data-test-scribe-history-entry
            data-title={{entry.title}}
            data-undone={{this.undone entry}}
          >
            <span class={{if entry.undone 'scribe-history-undone'}}>{{entry.title}}</span>
            {{#if entry.undone}}<Badge @variant='outline'>Undone</Badge>{{/if}}
          </li>
        {{else}}
          <li class='scribe-history-empty'>No history</li>
        {{/each}}
      </ol>
    </section>
  </template>
}
