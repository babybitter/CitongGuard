import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const required = ['../../frontend/dist/index.html']
const missing = required.filter((relative) => !existsSync(new URL(relative, import.meta.url)))

if (missing.length) {
  console.error(
    `Missing ${missing.join(', ')}. Run "pnpm --dir frontend build" before packaging the desktop client.`
  )
  process.exit(1)
}
