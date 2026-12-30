// Sprawdza limity znaków w listing.md
import { readFileSync } from 'node:fs'
const text = readFileSync(new URL('./listing.md', import.meta.url), 'utf8')
let bad = 0
for (const section of text.split(/^## /m).slice(1)) {
  const m = section.match(/^(.+?) \(.*?do (\d+)\)\n([\s\S]*)$/)
  if (!m) continue
  const [, title, limit, body] = m
  const n = [...body.trim()].length
  if (n > +limit) bad++
  console.log(`${n <= +limit ? 'OK  ' : 'ZA DŁUGO'} ${title}: ${n}/${limit}`)
}
process.exit(bad ? 1 : 0)
