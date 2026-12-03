# Harnesses

Scribe tests use harnesses. A harness is an object that knows the parts of one component. A test
asks the harness for a value, and it checks the value with a `should` matcher from
`@harnessed-ts/should`. A test does not query the DOM and does not use `assert.*` or
`expect(...)`.

`@scribe-ts/test-support` has all the harnesses, a fake search provider and a fake command
server. Each Scribe component has one harness. The harnesses extend `ScribeHarness`.

```gts
import { ember } from '@harnessed-ts/ember'
import { SearchHarness } from '@scribe-ts/test-support'

const search = new SearchHarness(ember())
await search.input.type('Earthsea')
await search.results.hitCount.should.equal(1)
await search.results.texts.should.eql(['A Wizard of Earthsea'])
```

A method of a harness is also a property that you can chain with `.should`. So
`search.results.hitCount.should.equal(1)` calls `hitCount()` and checks the answer.

## ScribeHarness

`ScribeHarness` is the base of all the harnesses. It has two methods: `state()` gives the
`data-state` attribute of the host, and `text()` gives the text of the host.

`ScribeHarness.at(env, selector)` makes a harness for any element. Use it for an element of your
own app, for example an `<output>` that shows what a command did:

```gts
import { testId } from '@harnessed-ts/core'

await ScribeHarness.at(ember(), testId('outcome')).text.should.equal('note.open done')
```

## The search harnesses

`SearchHarness` is the harness of `<Search>`. It has one child harness for each part. The
state of the search is `loading`, `ready` or `error`.

| Harness                   | Methods and children                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------------------- |
| `SearchHarness`           | `input`, `results`, `facets(legend)`, `pagination`, `empty`, `error`.                           |
| `SearchInputHarness`      | `type(text)`, `value()`, `label()`.                                                             |
| `SearchResultsHarness`    | `hits`, `texts()`, `hitCount()`, `isBusy()`.                                                    |
| `SearchHitHarness`        | `highlights`, `matches()`.                                                                      |
| `SearchHighlightHarness`  | `matches()`, `field()`.                                                                         |
| `SearchFacetsHarness`     | `values()`, `toggle(value)`, `isChecked(value)`.                                                |
| `SearchPaginationHarness` | `pages()`, `current()`, `goTo(page)`, `next()`, `previous()`, `canGoNext()`, `canGoPrevious()`. |
| `SearchEmptyHarness`      | The empty state. Use `text` and `should.be.absent()`.                                           |
| `SearchErrorHarness`      | `kind()`, `retry()`.                                                                            |

## The palette harnesses

| Harness               | Methods and children                                                                                                                                                                    |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PaletteHarness`      | `type(text)`, `query()`, `press(key)`, `sections()`, `items()`, `labels()`, `activeItem()`, `choose(label)`, `stepTitle()`, `error()`, `running()`, `empty()`, `showMore()`, `preview`. |
| `MenuItemHarness`     | `label()`, `keys()`, `kind()`, `isActive()`, `choose()`.                                                                                                                                |
| `PreviewPaneHarness`  | `fields()`, as `name: value`.                                                                                                                                                           |
| `CheatsheetHarness`   | `sections()`, `shortcuts()`, as `title: keys`.                                                                                                                                          |
| `HistoryPanelHarness` | `entries()`, `undo()`, `redo()`, `canUndo()`, `refusal()`, `dismiss()`.                                                                                                                 |

The palette is not in the DOM while it is closed. Use `await palette.should.be.absent()`.
`PaletteHarness.state` is the state of the palette statechart: `commands`, `loading`, `ready`,
`loading-more` or `running`.

## FakeSearchProvider

`FakeSearchProvider` is a search provider in memory. It has the whole query model: filters,
facets, highlights, sort, pages and typo tolerance of one edit. It passes the search suite of
`@scribe-ts/conformance`. Give it the indexes by name:

```ts
const provider = new FakeSearchProvider(
  { books: { schema: books, docs: BOOKS } },
  { delay: 50, failures: [new SearchError('auth', 'Bad key', { provider: 'fake', status: 401 })] },
)
```

| Option     | Meaning                                                                            |
| ---------- | ---------------------------------------------------------------------------------- |
| `supports` | The features that the fake declares. The default is all except `hybrid` and `geo`. |
| `delay`    | A wait in milliseconds before each answer, to test loading states.                 |
| `failures` | Errors for the next searches. Each one is used once, in order.                     |
| `embed`    | Makes the query vector when `semantic` has no `vector`.                            |

The property `queries` has each query that the fake got. Use it to check what a component sent.

This test uses the `failures` option and the harness of the error part:

```gts
import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { SearchError } from '@scribe-ts/core'
import { Search } from '@scribe-ts/ember'
import { FakeSearchProvider, SearchHarness } from '@scribe-ts/test-support'
import { BOOKS, books } from './scribe.ts'

module('Search errors', function (hooks) {
  setupRenderingTest(hooks)

  test('shows the error, and runs the search again', async function () {
    const provider = new FakeSearchProvider(
      { books: { schema: books, docs: BOOKS } },
      { failures: [new SearchError('auth', 'Bad key', { provider: 'fake', status: 401 })] },
    )
    await render(
      <template>
        <Search @provider={{provider}} @index={{books}} as |s|>
          <s.Error />
          <s.Results as |hit|><s.Hit>{{hit.document.title}}</s.Hit></s.Results>
        </Search>
      </template>,
    )
    const search = new SearchHarness(ember())
    await search.state.should.equal('error')
    await search.error.kind.should.equal('auth')
    await search.error.retry()
    await search.state.should.equal('ready')
    await search.error.should.be.absent()
    await search.results.hitCount.should.equal(3)
  })
})
```

## FakeCommandServer

`FakeCommandServer` is a command server in memory. It speaks the
[command protocol](../servers/protocol.md). Its `fetch` takes a `Request` and gives a
`Response`, so you give it to the commands client in place of the network.
`conformanceApp()` gives the notes app of the protocol: the commands `nav.home`, `note.create`,
`note.rename`, `note.delete`, `note.open`, `note.export` and `admin.purge`.

```ts
import { createCommandsClient } from '@scribe-ts/commands-client'
import { FakeCommandServer, conformanceApp } from '@scribe-ts/test-support'

const server = new FakeCommandServer(conformanceApp())
const client = createCommandsClient({
  baseUrl: 'http://scribe.test/scribe',
  fetch: server.fetch,
  backoff: { first: 10, max: 40 },
})
```

You can also write your own app. `FakeServerConfig` has `commands` (each with `run`, which gives
a result or a `job` of steps), `seed(store)`, `scopeOf`, `mount`, `testRoutes`, `defaultUser`,
`search` and `tokens`. `server.reset()` puts the store and the log back to the seed. With
`testRoutes: true`, the server reads the header `X-Test-User` and has `POST /test/reset`.

See [server commands](../palette/server-commands.md) and
[undo and history](../palette/undo-and-history.md) for tests that use the fake server.
