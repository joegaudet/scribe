// `pnpm conformance`: each case of the search suite against each provider of `providers.d/`.
// Each adapter track adds one file there. A provider runs only when each variable of its
// `requires` is set (ADR 0005).
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, it } from 'vitest'
import type { SearchProvider } from '@scribe-ts/core'
import { searchCases, type ProviderEntry } from '../src/index.ts'

const folder = join(import.meta.dirname, 'providers.d')
const entries = await Promise.all(
  readdirSync(folder)
    .filter(file => file.endsWith('.ts'))
    .sort()
    .map(async file => ((await import(join(folder, file))) as { default: ProviderEntry }).default),
)

const active = entries.filter(e => (e.requires ?? []).every(name => process.env[name]))
// `make()` must not call the network, so the suite reads the features at collection time.
const features = await Promise.all(active.map(async e => (await e.make()).supports))

for (const [n, entry] of active.entries()) {
  describe(`search suite: ${entry.name}`, () => {
    let provider: SearchProvider
    beforeAll(
      async () => {
        await entry.setup?.()
        provider = await entry.make()
      },
      (entry.timeout ?? 60) * 1000,
    )
    afterAll(async () => entry.teardown?.())

    const supports = features[n] ?? []
    for (const testCase of searchCases()) {
      // A case for a feature that the provider does not have is not a test of that provider.
      if (testCase.requires.every(feature => supports.includes(feature)))
        it(testCase.name, () => testCase.run(provider))
    }
  })
}
