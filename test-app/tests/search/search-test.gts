// The <Search> component and its parts, on the fake provider, through the search harnesses.
import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { tracked } from '@glimmer/tracking'
import { testId } from '@harnessed-ts/core'
import { ember } from '@harnessed-ts/ember'
import { SearchError } from '@scribe-ts/core'
import { Search, searchQueryParams, type SearchParams } from '@scribe-ts/ember'
import {
  ScribeHarness,
  SearchHarness,
  SearchHighlightHarness,
  SearchPaginationHarness,
} from '@scribe-ts/test-support'
import { BOOKS, books, fakeBooks } from './books.ts'

module('Search | <Search>', function (hooks) {
  setupRenderingTest(hooks)

  test('browses all books, and finds a book by the typed words', async function () {
    const provider = fakeBooks()
    await render(
      <template>
        <Search @provider={{provider}} @index={{books}} @perPage={{5}} as |s|>
          <s.Input />
          <s.Results as |hit|>
            <s.Hit><s.Highlight @hit={{hit}} @field="title" /></s.Hit>
          </s.Results>
        </Search>
      </template>,
    )
    const search = new SearchHarness(ember())
    await search.state.should.equal('ready')
    await search.results.hitCount.should.equal(5)
    await search.input.label.should.equal('Search')
    await search.input.type('Earthsea')
    await search.input.value.should.equal('Earthsea')
    await search.results.texts.should.eql(['A Wizard of Earthsea'])
    await search.results.hits.first().matches.should.eql(['Earthsea'])
  })

  test('marks each matched word of a field', async function () {
    const provider = fakeBooks()
    await render(
      <template>
        <Search @provider={{provider}} @index={{books}} @q="war worlds" as |s|>
          <s.Results as |hit|>
            <s.Hit><s.Highlight @hit={{hit}} @field="title" /></s.Hit>
          </s.Results>
        </Search>
      </template>,
    )
    const highlight = new SearchHighlightHarness(ember())
    await highlight.text.should.equal('The War of the Worlds')
    await highlight.matches.should.eql(['War', 'Worlds'])
    await highlight.field.should.equal('title')
  })

  test('refines by a facet value, and unchecks it', async function () {
    const provider = fakeBooks()
    await render(
      <template>
        <Search @provider={{provider}} @index={{books}} @perPage={{50}} as |s|>
          <s.Facets @field="genre" @label="Genre" />
          <s.Results as |hit|><s.Hit>{{hit.document.title}}</s.Hit></s.Results>
        </Search>
      </template>,
    )
    const search = new SearchHarness(ember())
    const genre = search.facets('Genre')
    const mysteries = BOOKS.filter(b => b.genre === 'mystery').length
    await genre.values.should.include(`mystery (${mysteries})`)
    await genre.toggle('mystery')
    await genre.isChecked('mystery').should.be.true()
    await search.results.hitCount.should.equal(mysteries)
    await genre.toggle('mystery')
    await genre.isChecked('mystery').should.be.false()
    await search.results.hitCount.should.equal(BOOKS.length)
  })

  test('moves between pages', async function () {
    const provider = fakeBooks()
    await render(
      <template>
        <Search @provider={{provider}} @index={{books}} @perPage={{3}} as |s|>
          <s.Results as |hit|><s.Hit>{{hit.document.title}}</s.Hit></s.Results>
          <s.Pagination />
        </Search>
      </template>,
    )
    const pages = new SearchPaginationHarness(ember())
    const search = new SearchHarness(ember())
    await pages.pages.should.eql(['1', '2', '3', '…', '8'])
    await pages.current.should.equal(1)
    await pages.canGoPrevious.should.be.false()
    await pages.next()
    await pages.current.should.equal(2)
    await pages.goTo(8)
    await pages.current.should.equal(8)
    await pages.canGoNext.should.be.false()
    await search.results.hitCount.should.equal(3)
    await pages.previous()
    await pages.current.should.equal(7)
  })

  test('hides the pages when there is one page', async function () {
    const provider = fakeBooks()
    await render(
      <template>
        <Search @provider={{provider}} @index={{books}} @perPage={{50}} as |s|>
          <s.Pagination />
        </Search>
      </template>,
    )
    await new SearchHarness(ember()).pagination.should.be.absent()
  })

  test('shows the empty state when nothing matches', async function () {
    const provider = fakeBooks()
    await render(
      <template>
        <Search @provider={{provider}} @index={{books}} as |s|>
          <s.Input />
          <s.Empty />
        </Search>
      </template>,
    )
    const search = new SearchHarness(ember())
    await search.empty.should.be.absent()
    await search.input.type('xylophonequartz')
    await search.empty.text.should.match(/No results\s+No result matches “xylophonequartz”\./)
  })

  test('shows the error, and runs the search again', async function () {
    const provider = fakeBooks({
      failures: [new SearchError('auth', 'Bad key', { provider: 'fake', status: 401 })],
    })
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
    await search.error.text.should.match(/The search key is not valid\./)
    await search.error.retry()
    await search.state.should.equal('ready')
    await search.error.should.be.absent()
    await search.results.hitCount.should.equal(20)
  })

  test('keeps the query and the page in query params', async function () {
    const provider = fakeBooks()
    const params = searchQueryParams<'genre'>()
    // A controller with the three query params.
    class Url {
      @tracked q: string | null = 'the'
      @tracked page: number | string | null = null
      @tracked refine: string | null = null
      get search() {
        return params.parse(this)
      }
      update = (state: SearchParams<'genre'>) => Object.assign(this, params.serialize(state))
    }
    const url = new Url()
    await render(
      <template>
        <Search
          @provider={{provider}}
          @index={{books}}
          @perPage={{2}}
          @q={{url.search.q}}
          @page={{url.search.page}}
          @refinements={{url.search.refinements}}
          @onChange={{url.update}}
          as |s|
        >
          <s.Input />
          <s.Pagination />
        </Search>
        <output data-test-url>q={{url.q}} page={{url.page}} refine={{url.refine}}</output>
      </template>,
    )
    const search = new SearchHarness(ember())
    const shown = ScribeHarness.at(ember(), testId('url'))
    await search.input.value.should.equal('the')
    await shown.text.should.equal('q=the page= refine=')
    await search.pagination.goTo(2)
    await shown.text.should.equal('q=the page=2 refine=')
    await search.input.type('time')
    await shown.text.should.equal('q=time page= refine=')
  })
})
