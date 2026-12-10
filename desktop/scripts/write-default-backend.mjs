import { mkdir, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { normalizeOrigin } from '../local-server.mjs'

const target = fileURLToPath(new URL('../generated/default-backend.json', import.meta.url))
const raw = process.env.CITONG_DESKTOP_DEFAULT_BACKEND

if (!raw) {
  await rm(target, { force: true })
  console.log('No CITONG_DESKTOP_DEFAULT_BACKEND set; the client will ask for a server address on first launch.')
} else {
  const origin = normalizeOrigin(raw)
  await mkdir(fileURLToPath(new URL('../generated/', import.meta.url)), { recursive: true })
  await writeFile(target, `${JSON.stringify({ origin }, null, 2)}\n`, 'utf8')
  console.log(`Baked default server origin ${origin}`)
}
