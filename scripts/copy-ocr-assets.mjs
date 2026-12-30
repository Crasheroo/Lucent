// Kopiuje silnik OCR i dane językowe do public/ocr, żeby skan paragonów
// działał offline i bez pobierania czegokolwiek z zewnętrznego CDN.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const modules = join(root, 'node_modules')
const out = join(root, 'public', 'ocr')
mkdirSync(out, { recursive: true })

copyFileSync(join(modules, 'tesseract.js/dist/worker.min.js'), join(out, 'worker.min.js'))
for (const file of ['tesseract-core-simd-lstm.wasm.js', 'tesseract-core-lstm.wasm.js']) {
  copyFileSync(join(modules, 'tesseract.js-core', file), join(out, file))
}

// Bez .gz: narzędzia Androida potrafią rozpakować takie pliki i zmienić im nazwę
for (const lang of ['pol', 'eng']) {
  const gz = readFileSync(join(modules, `@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`))
  writeFileSync(join(out, `${lang}.traineddata`), gunzipSync(gz))
}

console.log('OCR: pliki skopiowane do public/ocr')
