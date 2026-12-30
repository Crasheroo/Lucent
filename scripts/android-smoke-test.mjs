// Test prawdziwego APK na emulatorze: start, menu, przycisk wstecz, skan offline, przypomnienie.
// Użycie: node scripts/android-smoke-test.mjs ścieżka/do/app-debug.apk
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'

const APK = process.argv[2]
const PKG = 'com.lucent.finance.test'
const OUT = 'android-test'
mkdirSync(OUT, { recursive: true })

const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 64e6 })
const shell = (cmd) => adb('shell', cmd)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const results = []
const check = (name, ok, info = '') => {
  results.push(ok)
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${info}`)
}
const screenshot = (name) =>
  writeFileSync(`${OUT}/${name}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64e6 }))

// ── Połączenie z WebView przez DevTools ──
let ws, nextId = 0
const pending = new Map()
async function connect() {
  for (let i = 0; i < 40; i++) {
    try {
      const pid = shell(`pidof ${PKG}`).trim()
      adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`)
      const pages = await (await fetch('http://127.0.0.1:9333/json')).json()
      const page = pages.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'))
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl)
        await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail })
        ws.onmessage = ({ data }) => {
          const msg = JSON.parse(data)
          pending.get(msg.id)?.(msg)
          pending.delete(msg.id)
        }
        return
      }
    } catch { /* aplikacja jeszcze startuje */ }
    await sleep(1500)
  }
  throw new Error('Nie udało się połączyć z WebView')
}
async function js(expression) {
  const id = ++nextId
  const msg = await new Promise((ok) => {
    pending.set(id, ok)
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
  })
  if (msg.result?.exceptionDetails) throw new Error(JSON.stringify(msg.result.exceptionDetails).slice(0, 400))
  return msg.result?.result?.value
}
async function waitFor(expression, ms = 15000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(500)) {
    try { if (await js(expression)) return true } catch { /* strona się przeładowuje */ }
  }
  return false
}
const path = () => js('location.pathname')
const clickText = (text) => js(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.includes(${JSON.stringify(text)}) && b.offsetParent); b?.click(); return !!b })()`)
const back = async () => { shell('input keyevent 4'); await sleep(1500) }

// ── Test ──
// Na wolnym emulatorze systemowe okna „nie odpowiada” zasłaniają aplikację i przejmują „wstecz”
shell('settings put global hide_error_dialogs 1')
shell('am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS || true')
adb('install', '-r', APK)
shell(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`)
shell(`am start -W -n ${PKG}/com.lucent.finance.MainActivity`)
await connect()
check('start: ekran powitalny zamiast czarnego ekranu', await waitFor(`location.pathname === '/setup' && document.body.innerText.includes('Lucent')`))
await sleep(2500)
screenshot('1-start')
console.log('WebView:', await js('navigator.userAgent'))

await js(`localStorage.setItem('lucent-storage', JSON.stringify({ version: 1, state: {
  profile: { name: 'Test', salary: 8000, currency: 'PLN', setupDone: true, salaryDay: 1, hourlyRate: 0 },
  settings: { theme: 'dark', accent: '#0a84ff', language: 'pl', currency: 'PLN', dailyReminder: false, reminderTime: '21:00' } } }));
  setTimeout(() => location.replace('/'), 50); 1`)
await sleep(3000)
check('ekran główny', await waitFor(`location.pathname === '/' && document.body.innerText.includes('Budżet')`))
await sleep(1000)
screenshot('2-glowny')

const bar = await js(`({ navBottom: [...document.querySelectorAll('nav')].at(-1).getBoundingClientRect().bottom, view: innerHeight })`)
check('pasek menu mieści się na ekranie', bar.navBottom <= bar.view + 1, JSON.stringify(bar))

await clickText('Więcej'); await sleep(1200); screenshot('3-wiecej')
await clickText('Godziny pracy'); await sleep(1200)
check('menu: Więcej → Godziny pracy', await path() === '/work-hours')
screenshot('4-godziny')
await back(); check('wstecz: Godziny pracy → Więcej', await path() === '/more', await path())
await back(); check('wstecz: Więcej → Przegląd', await path() === '/', await path())

// „Wstecz” zamyka najpierw otwarte okienko
await js(`document.querySelector('[aria-label="Dodaj wydatek"]').click(); 1`); await sleep(1000)
await back()
check('wstecz zamyka okienko dodawania', await js(`!document.querySelector('[data-back-closes]')`) && shell('dumpsys activity activities | grep -m1 topResumedActivity || true').includes(PKG))

// Skan bez internetu
shell('svc wifi disable'); shell('svc data disable'); await sleep(2500)
await js(`document.querySelector('[aria-label="Dodaj wydatek"]').click(); 1`); await sleep(1000)
screenshot('5-dodaj')
await clickText('Skanuj paragon'); await sleep(2500)
if (!/com\.lucent/.test(shell('dumpsys activity activities | grep -m1 -E "topResumedActivity|mResumedActivity" || true'))) await back()
await waitFor(`!!document.querySelector('input[type=file]')`)
await js(`(async () => {
  const c = document.createElement('canvas'); c.width = 720; c.height = 620
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 720, 620); g.fillStyle = '#000'; g.font = '30px monospace'
  ;['BIEDRONKA 1234', 'ul. Piotrkowska 10', '2026-12-28   nr 4567', 'PARAGON FISKALNY', 'Mleko 2%          3,99', 'Maslo extra      14,48', 'SUMA PLN         18,47'].forEach((l, i) => g.fillText(l, 30, 70 + i * 75))
  const blob = await new Promise(r => c.toBlob(r, 'image/png'))
  const dt = new DataTransfer(); dt.items.add(new File([blob], 'paragon.png', { type: 'image/png' }))
  const input = document.querySelector('input[type=file]'); input.files = dt.files
  input.dispatchEvent(new Event('change', { bubbles: true })) })()`)
await waitFor(`document.body.innerText.includes('✅') || document.body.innerText.includes('Błąd skanowania')`, 90000)
const amount = await js(`document.querySelector('input[inputmode=decimal]')?.value`)
check('skan paragonu bez internetu', amount === '18.47', `kwota: ${amount}`)
screenshot('6-skan')
await js(`[...document.querySelectorAll('button')].filter(b => b.textContent.trim() === 'Dodaj wydatek' && b.offsetParent).at(-1).click()`); await sleep(1500)
check('wydatek zapisany', await js(`JSON.parse(localStorage['lucent-storage']).state.expenses.length`) === 1)
shell('svc wifi enable'); shell('svc data enable')

// Analiza: podsumowanie trafia do systemowego okna udostępniania
await js(`setTimeout(() => location.replace('/analytics'), 50); 1`); await sleep(3500)
await clickText('Udostępnij podsumowanie'); await sleep(3000)
const top = shell('dumpsys activity activities | grep -m1 topResumedActivity || true')
check('analiza: okno udostępniania się otwiera', /chooser|resolver/i.test(top), top.trim().slice(0, 140))
await back()

// Przypomnienie za 2 minuty
await js(`setTimeout(() => location.replace('/settings'), 50); 1`); await sleep(3000)
await waitFor(`!!document.querySelector('[role=switch]')`)
check('na Androidzie nie ma przycisku Google', !(await js(`document.body.innerText.includes('(Google)')`)))
check('bez klucza Gemini, z eksportem danych', await js(`!document.body.textContent.includes('Gemini') && document.body.textContent.includes('Eksportuj dane')`))
await js(`document.querySelector('[role=switch]').click(); 1`); await sleep(2000)
const [h, m] = shell(`date -d @$(( $(date +%s) + 120 )) +%H:%M`).trim().split(':')
await js(`(() => { const i = document.querySelector('input[type=time]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '${h}:${m}'); i.dispatchEvent(new Event('input', { bubbles: true })); i.scrollIntoView({ block: 'center' }) })()`)
await sleep(2000); screenshot('7-przypomnienie')
check('przypomnienie włączone', await js(`JSON.parse(localStorage['lucent-storage']).state.settings.reminderTime`) === `${h}:${m}`, `${h}:${m}`)
shell('input keyevent 3')
const active = () => shell('dumpsys notification --noredact').split('Archive')[0].split('NotificationRecord').filter((r) => r.includes(PKG) && r.includes('wydatki')).length
let shown = 0
const started = Date.now()
while (!shown && Date.now() - started < 15 * 60_000) { await sleep(10_000); shown = active() }
check('przypomnienie się pojawiło', shown > 0, `po ${Math.round((Date.now() - started) / 1000)} s`)
shell('cmd statusbar expand-notifications'); await sleep(2000); screenshot('8-powiadomienie'); shell('cmd statusbar collapse')
const alarm = shell(`dumpsys alarm | grep -A 12 -E "^ +(RTC|ELAPSED).*${PKG}" | grep -m2 -E "origWhen|whenElapsed" || true`).trim()
console.log('następny alarm:', alarm.slice(0, 300))
check('następne przypomnienie jest zaplanowane', alarm.length > 0)

// Jasny motyw: paski systemowe mają się dopasować
shell(`am start -n ${PKG}/com.lucent.finance.MainActivity`); await sleep(2500)
await clickText('Jasny'); await sleep(1500); screenshot('9-jasny'); await clickText('Ciemny')

// Wyjście z aplikacji
shell(`am start -n ${PKG}/com.lucent.finance.MainActivity`); await sleep(2500)
await js(`setTimeout(() => location.replace('/'), 50); 1`); await sleep(3000)
await back()
check('wstecz na głównym ekranie zamyka aplikację', !shell('dumpsys activity activities | grep -m1 topResumedActivity || true').includes(PKG))

const crash = shell('logcat -d -b crash || true')
check('brak awarii aplikacji', !crash.includes(PKG), crash.slice(0, 600))
console.log(`\n${results.filter(Boolean).length} z ${results.length} testów OK`)
process.exit(results.every(Boolean) ? 0 : 1)
