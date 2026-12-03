// Starts the conformance app on one host for `pnpm conformance`, with no build step:
//
//   node packages/server/tests/conformance/start.ts <express|fastify|hono|next> <port>
//   node packages/server/tests/conformance/start.ts postgres <port>   (needs SCRIBE_PG_URL)
//
// esbuild bundles the host module, the source of the `@scribe-ts/*` packages and their
// dependencies. `pg` stays outside (its native part is optional), so the bundle goes in
// `node_modules/.cache`, where `pg` resolves.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build, type Plugin } from 'esbuild'

const [host = '', port = ''] = process.argv.slice(2)
if (!['express', 'fastify', 'hono', 'next', 'postgres'].includes(host) || !/^\d+$/.test(port))
  throw new Error('Usage: start.ts <express|fastify|hono|next|postgres> <port>')

const root = join(import.meta.dirname, '../../../..')
const sources: Plugin = {
  name: 'scribe-sources',
  setup(builder) {
    builder.onResolve({ filter: /^@scribe-ts\/[\w-]+$/ }, args => ({
      path: join(root, 'packages', args.path.slice('@scribe-ts/'.length), 'src/index.ts'),
    }))
  },
}
const folder = join(root, 'node_modules/.cache/scribe-conformance')
mkdirSync(folder, { recursive: true })
const outfile = join(folder, `${host}.cjs`)
await build({
  entryPoints: [
    host === 'postgres'
      ? join(import.meta.dirname, 'postgres-host.ts')
      : join(root, 'packages', host, 'tests/conformance/host.ts'),
  ],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['pg', 'pg-native'],
  target: 'node22',
  outfile,
  plugins: [sources],
  logLevel: 'warning',
})
const module = (await import(pathToFileURL(outfile).href)) as {
  serve(port: number): Promise<unknown>
}
await module.serve(Number(port))
console.log(`The conformance app on ${host} listens on http://127.0.0.1:${port}/scribe`)
