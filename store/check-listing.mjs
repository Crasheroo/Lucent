// Sprawdza limity znaków w listing.md
import { readFileSync } from 'node:fs'
const text = readFileSync(new URL('./listing.md', import.meta.url), 'utf8')
let bad = 0
for (const [, title, limit, body] of text.matchAll(/^## (.+?) \(.*?do (\d+)\)\n([\s\S]*?)(?=\n## |$)/gm)) {
  const n = [...body.trim()].length
  if (n > +limit) bad++
  console.log(`${n <= +limit ? 'OK  ' : 'ZA DŁUGO'} ${title}: ${n}/${limit}`)
}
process.exit(bad ? 1 : 0)
