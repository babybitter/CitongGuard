import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const distDir = fileURLToPath(new URL('../dist/', import.meta.url))
const extensions = process.argv.slice(2)
const entries = (await readdir(distDir)).filter((name) =>
  extensions.some((extension) => name.endsWith(extension))
)

if (entries.length === 0) {
  console.error(`No artifacts matching ${extensions.join(', ')} in ${distDir}`)
  process.exit(1)
}

const lines = []
for (const name of entries.sort()) {
  const digest = createHash('sha256').update(await readFile(path.join(distDir, name))).digest('hex')
  lines.push(`${digest}  ${name}`)
}

await writeFile(path.join(distDir, 'SHA256SUMS.txt'), `${lines.join('\n')}\n`, 'utf8')
console.log(`Wrote SHA256SUMS.txt for ${entries.length} artifact(s)`)
