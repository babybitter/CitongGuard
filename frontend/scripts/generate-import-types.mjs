import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const expected = [
  'src/types/import/auto-imports.d.ts',
  'src/types/import/components.d.ts'
]

// unplugin-auto-import resolves Element Plus globals while transforming modules and
// only writes its declarations at buildEnd, so a discarded build is the cheapest
// way to produce the type files that vue-tsc needs on a clean checkout.
await build({
  root,
  configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
  logLevel: 'warn',
  build: {
    write: false,
    minify: false,
    sourcemap: false,
    reportCompressedSize: false
  }
})

const missing = expected.filter((path) => !existsSync(new URL(`../${path}`, import.meta.url)))
if (missing.length) {
  throw new Error(`Failed to generate import declarations: ${missing.join(', ')}`)
}
console.log(`Generated ${expected.join(', ')}`)
