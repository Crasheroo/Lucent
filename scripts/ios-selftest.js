// Wstrzykiwane tylko do kopii aplikacji na symulatorze w CI (nigdy do wydania).
// Wyniki trafiają na konsolę urządzenia jako linie SELFTEST.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const say = (line) => console.log('SELFTEST ' + line)
  const check = (name, ok, info = '') => say(`${ok ? 'OK' : 'FAIL'} ${name} ${info}`)
  const shot = async (name) => { say('SHOT ' + name); await sleep(4000) }
  const click = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent.includes(text) && b.offsetParent)?.click()
  const until = async (fn, ms) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(300)) if (fn()) return true; return false }
  const phase = sessionStorage.getItem('phase')
  try {
    if (!phase) {
      check('start', await until(() => location.pathname === '/setup' && document.body.innerText.includes('Zaczynamy'), 20000), location.pathname)
      await shot('1-start')
      sessionStorage.setItem('phase', '2')
      localStorage.setItem('lucent-storage', JSON.stringify({ version: 1, state: {
        profile: { name: 'Test', salary: 8000, currency: 'PLN', setupDone: true, salaryDay: 1, hourlyRate: 0 },
        settings: { theme: 'dark', accent: '#0a84ff', language: 'pl', currency: 'PLN' } } }))
      location.replace('/')
      return
    }
    check('ekran główny', await until(() => document.body.innerText.includes('Budżet'), 20000))
    await shot('2-glowny')
    click('Więcej'); await sleep(1000)
    check('menu Więcej', location.pathname === '/more'); await shot('3-wiecej')
    click('Ustawienia'); await sleep(1000)
    check('ustawienia bez Google i bez wyboru języka', location.pathname === '/settings' && !document.body.innerText.includes('(Google)') && !document.body.innerText.includes('Język'))
    check('eksport danych', document.body.innerText.includes('Eksportuj dane'))
    check('bez klucza Gemini w wersji do sklepu', !document.body.textContent.includes('Gemini'))
    await shot('4-ustawienia')
    document.querySelector('[aria-label="Dodaj wydatek"]').click(); await sleep(800); await shot('5-dodaj')
    click('Wpisz ręcznie'); await sleep(500); document.querySelector('[data-back-closes]').click(); await sleep(500)
    history.pushState({ idx: 99 }, '', '/add-expense'); dispatchEvent(new PopStateEvent('popstate', { state: { idx: 99 } }))
    check('ekran skanera', await until(() => document.querySelector('input[capture]'), 8000), location.pathname)
    const c = document.createElement('canvas'); c.width = 720; c.height = 620
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 720, 620); g.fillStyle = '#000'; g.font = '30px Menlo'
    ;['BIEDRONKA 1234', 'ul. Piotrkowska 10', '2026-12-28   nr 4567', 'PARAGON FISKALNY', 'Mleko 2%          3,99', 'Maslo extra      14,48', 'SUMA PLN         18,47'].forEach((l, i) => g.fillText(l, 30, 70 + i * 75))
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'))
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'p.png', { type: 'image/png' }))
    const input = document.querySelector('input[capture]'); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }))
    await until(() => /✅|Błąd skanowania/.test(document.body.innerText), 90000)
    const amount = document.querySelector('input[inputmode=decimal]')?.value
    check('skan paragonu', amount === '18.47', `${amount} ${(document.body.innerText.match(/Błąd skanowania[^\n]*/) || [''])[0]}`)
    await shot('6-skan')
    const bar = [...document.querySelectorAll('nav')].at(-1).getBoundingClientRect()
    check('pasek menu na ekranie', bar.bottom <= innerHeight + 1, `${bar.bottom}/${innerHeight}`)
  } catch (e) { check('bez wyjątków', false, String(e)) }
  say('DONE')
})()
