import { PageNav } from 'kolay/components'
import { title } from '../titles.ts'
import GuidePalette from '../guide-palette.gts'

const LOGO = `${import.meta.env.BASE_URL}logo.svg`
const SITE = 'https://joegaudet.com/scribe/'

/** On phones the contents start collapsed, so the page is not pushed below the fold. */
const WIDE = typeof matchMedia === 'function' && matchMedia('(min-width: 861px)').matches

/** The guide's chrome: header, contents and footer. */
<template>
  <header class='guide-header'>
    <a class='guide-brand' href={{SITE}}>
      <img src={{LOGO}} alt='' width='26' height='26' />
      <strong>Scribe</strong>
      <span class='guide-tag'>Guide</span>
    </a>
    <nav aria-label='Site'>
      <GuidePalette />
      <a href={{SITE}}>Home</a>
      <a href='https://github.com/joegaudet/scribe'>GitHub</a>
    </nav>
  </header>

  <div class='guide-layout'>
    <details class='guide-sidebar' open={{WIDE}}>
      <summary>Contents</summary>
      <PageNav aria-label='Guide'>
        <:page as |x|>
          <x.Link>{{title x.page.name}}</x.Link>
        </:page>
        <:collection as |x|>
          {{title x.collection.name}}
        </:collection>
      </PageNav>
    </details>

    <main class='guide-main'>
      {{outlet}}
    </main>
  </div>

  <footer class='guide-footer'>
    <p>
      Scribe is part of
      <a href='https://ember-workbench.dev/'>Ember Workbench</a>. MIT licence.
    </p>
    <p>
      More open source from
      <a href='https://joegaudet.com/'>Joe Gaudet</a>:
      <a href='https://joegaudet.com/harnessed/'>harnessed</a>
      ·
      <a href='https://joegaudet.com/ember-formwright/'>Formwright</a>
      ·
      <a href='https://joegaudet.com/real-enums/'>real-enums</a>
      ·
      <a href='https://joegaudet.com/ember-joinery/'>Joinery</a>
      ·
      <a href='https://joegaudet.com/ember-marquetry/'>Marquetry</a>
      ·
      <a href='https://joegaudet.com/switchyard/'>switchyard</a>
      ·
      <a href='https://joegaudet.com/benchdog/'>Benchdog</a>
      ·
      <a href={{SITE}} aria-current='page'>Scribe</a>
    </p>
  </footer>
</template>
