// Bundles the demo backend with esbuild.
//
//   node demo/neon/build.mjs function   # dist/index.mjs and dist/function.zip, for Neon
//   node demo/neon/build.mjs load       # bundles load.ts and runs it (needs DATABASE_URL)
//
// The bundle format follows https://neon.com/docs/compute/functions/deploy (ESM, one
// `index.mjs`, a banner that gives `require` to the CommonJS part of `pg`).
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const here = import.meta.dirname
const mode = process.argv[2]
const banner =
  "import{createRequire as ___cr}from'module';import{fileURLToPath as ___f}from'url';import{dirname as ___d}from'path';const require=___cr(import.meta.url);const __filename=___f(import.meta.url);const __dirname=___d(__filename);"

if (mode === 'function') {
  const dist = join(here, 'dist')
  rmSync(dist, { recursive: true, force: true })
  mkdirSync(dist)
  await build({
    entryPoints: [join(here, 'src/index.ts')],
    bundle: true,
    platform: 'node',
    target: 'node24',
    format: 'esm',
    banner: { js: banner },
    external: ['pg-native'],
    outfile: join(dist, 'index.mjs'),
    minify: true,
    logLevel: 'warning',
  })
  execFileSync('zip', ['-j', '-q', join(dist, 'function.zip'), join(dist, 'index.mjs')])
  console.log('dist/function.zip')
} else if (mode === 'load') {
  // The bundle goes below node_modules, where `pg` resolves.
  const folder = join(here, '../../node_modules/.cache/scribe-demo')
  mkdirSync(folder, { recursive: true })
  const outfile = join(folder, 'load.mjs')
  await build({
    entryPoints: [join(here, 'load.ts')],
    bundle: true,
    platform: 'node',
    target: 'node24',
    format: 'esm',
    external: ['pg', 'pg-native'],
    outfile,
    logLevel: 'warning',
    // load.ts reads its files next to itself.
    define: { 'import.meta.url': JSON.stringify(pathToFileURL(join(here, 'load.ts')).href) },
  })
  await import(pathToFileURL(outfile).href)
} else {
  throw new Error('Usage: node demo/neon/build.mjs <function|load>')
}
