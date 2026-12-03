import { expect, it } from 'vitest'
import { pageItems } from '../src/page-items.ts'

it('gives each page when there are seven or fewer', () => {
  expect(pageItems(1, 0)).toEqual([])
  expect(pageItems(2, 5)).toEqual([1, 2, 3, 4, 5])
})

it('gives the first, the last and the pages next to the current page, with gaps', () => {
  expect(pageItems(1, 20)).toEqual([1, 2, 3, 'gap', 20])
  expect(pageItems(10, 20)).toEqual([1, 'gap', 9, 10, 11, 'gap', 20])
  expect(pageItems(19, 20)).toEqual([1, 'gap', 18, 19, 20])
  expect(pageItems(3, 20)).toEqual([1, 2, 3, 4, 'gap', 20])
})
