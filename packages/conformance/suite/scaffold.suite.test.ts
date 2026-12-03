import { expect, it } from 'vitest'
import { PACKAGE_NAME } from '../src/index.ts'

// A placeholder, so `pnpm conformance` has one test before the suites of M0 step 2.
it('loads the conformance package', () => {
  expect(PACKAGE_NAME).toBe('@scribe-ts/conformance')
})
