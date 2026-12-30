// Analiza wydatków w całości na urządzeniu: prognoza, powtarzalne płatności,
// nietypowe wydatki i zmiany w kategoriach. Bez AI i bez wysyłania danych.
import { getPayPeriod, getPastPayPeriod } from '../utils/payPeriod.js'
import { merchantKey } from './merchants.js'

const DAY = 86_400_000
const MAX_PERIODS = 6
const STALE_DAYS = 10
// Codzienne zakupy: powtórki są tu normalne i nic nie znaczą
const EVERYDAY = new Set(['food', 'restaurants', 'transport'])

const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
// round, a nie floor: dzień zmiany czasu ma 23 albo 25 godzin
const dayDiff = (a, b) => Math.round((midnight(b) - midnight(a)) / DAY)
const sum = (list) => list.reduce((s, e) => s + e.amount, 0)

export function median(values) {
  if (!values.length) return 0
  const s = [...values].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

function monthlyAmount(r) {
  if (r.frequency === 'yearly') return r.amount / 12
  if (r.frequency === 'weekly') return r.amount * 4.33
  return r.amount
}

// Dzieli wydatki na bieżący okres i pełne okresy z danymi (najnowszy pierwszy)
function splitPeriods(expenses, now, salaryDay) {
  const items = expenses
    .map((e) => ({ ...e, d: new Date(e.date), key: merchantKey(e.description) }))
    .filter((e) => e.amount > 0 && !isNaN(e.d))
    .sort((a, b) => a.d - b.d)
  const within = ({ start, end }) => items
    .filter((e) => e.d >= start && e.d <= end)
    .map((e) => ({ ...e, day: dayDiff(start, e.d) }))

  const period = getPayPeriod(now, salaryDay)
  const current = {
    ...period,
    items: within(period),
    today: dayDiff(period.start, now),
    length: dayDiff(period.start, period.end) + 1,
  }

  const past = []
  for (let i = 1; i <= MAX_PERIODS; i++) {
    const p = getPastPayPeriod(now, salaryDay, i)
    // Okres, w którym ktoś dopiero zaczął zapisywać wydatki, jest niepełny
    if (!items.length || dayDiff(p.start, items[0].d) > 5) break
    const list = within(p)
    if (list.length) past.push({ ...p, items: list })
  }
  return { items, current, past }
}

// ── Powtarzalne płatności ─────────────────────────────────────

// Rozdziela różne kwoty u tego samego sprzedawcy (np. kilka usług w Google Play)
function clusterByAmount(list, tolerance) {
  const sorted = [...list].sort((a, b) => a.amount - b.amount)
  const clusters = []
  for (const e of sorted) {
    const last = clusters.at(-1)
    if (last && e.amount <= last.at(-1).amount * (1 + tolerance)) last.push(e)
    else clusters.push([e])
  }
  return clusters.map((c) => c.sort((a, b) => a.d - b.d))
}

function rhythm(list) {
  if (list.length < 2) return null
  const gaps = list.slice(1).map((e, i) => dayDiff(list[i].d, e.d))
  const all = (min, max) => gaps.every((g) => g >= min && g <= max)
  if (all(24, 38)) {
    const enough = list.length >= 3 || list[0].category === 'subscriptions'
    return enough ? 'monthly' : null
  }
  if (all(350, 380)) return 'yearly'
  return null
}

export function findRepeating(items, now) {
  const groups = new Map()
  for (const e of items) {
    if (!e.key || EVERYDAY.has(e.category)) continue
    if (!groups.has(e.key)) groups.set(e.key, [])
    groups.get(e.key).push(e)
  }

  const found = []
  for (const [key, list] of groups) {
    const amounts = list.map((e) => e.amount)
    const steady = Math.max(...amounts) <= Math.min(...amounts) * 2
    const candidates = steady && rhythm(list) ? [list] : clusterByAmount(list, 0.15)
    for (const c of candidates) {
      const every = rhythm(c)
      if (!every) continue
      const last = c.at(-1)
      if (dayDiff(last.d, now) > (every === 'monthly' ? 45 : 380)) continue // już nieaktywna
      const before = c.at(-2)
      const typical = every === 'monthly' ? median(c.slice(-6).map((e) => e.amount)) : last.amount
      found.push({
        key,
        name: last.description,
        category: last.category,
        every,
        amount: last.amount,
        monthly: every === 'monthly' ? typical : last.amount / 12,
        yearly: every === 'monthly' ? typical * 12 : last.amount,
        lastDate: last.date,
        // Podwyżka: stała wcześniej kwota wzrosła (rachunki o zmiennej kwocie pomijamy)
        raisedFrom: isRaise(c) ? before.amount : null,
        ids: c.map((e) => e.id),
      })
    }
  }
  return found.sort((a, b) => b.yearly - a.yearly)
}

function isRaise(list) {
  if (list.length < 3) return false
  const last = list.at(-1).amount
  const earlier = list.slice(0, -1).slice(-3).map((e) => e.amount)
  const stable = Math.max(...earlier) - Math.min(...earlier) <= earlier[0] * 0.01
  return stable && last >= earlier.at(-1) * 1.03
}

// Sama zgodna kwota wystarcza tylko wtedy, gdy wydatek też powtarza się co miesiąc
function matchesRecurring(r, e, repeats) {
  const name = merchantKey(r.name)
  const sameAmount = Math.abs(r.amount - e.amount) <= r.amount * 0.02
  const sameName = name.length > 2 && (e.key.includes(name) || name.includes(e.key))
  return (sameAmount && repeats) || (sameName && Math.abs(r.amount - e.amount) <= r.amount * 0.3)
}

// Stałe płatności zapisane też jako wydatek (np. z importu) wolno policzyć tylko raz
function splitRecurring(recurring, current, past, now, repeatingIds) {
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const active = recurring.filter((r) => r.active && !(r.suspendedMonths || []).includes(month))
  const missingFrom = (list) => active
    .filter((r) => r.frequency === 'weekly' || !list.some((e) => matchesRecurring(r, e, repeatingIds.has(e.id))))
    .reduce((s, r) => s + monthlyAmount(r), 0)
  return {
    // Jeszcze nie ma ich w wydatkach bieżącego okresu
    pending: missingFrom(current.items),
    // Nie ma ich też w historii, więc prognoza ich nie widzi
    extra: missingFrom([...current.items, ...(past[0]?.items || [])]),
  }
}

export function recurringTotals({ expenses = [], recurring = [], salaryDay = 1, now = new Date() }) {
  if (!recurring.length) return { pending: 0, extra: 0 }
  const { items, current, past } = splitPeriods(expenses, now, salaryDay)
  const ids = new Set(findRepeating(items, now).flatMap((r) => r.ids))
  return splitRecurring(recurring, current, past, now, ids)
}

// ── Prognoza na koniec okresu ─────────────────────────────────
// Do tego, co już wydano, dodaje medianę wydatków z tej samej reszty poprzednich okresów.
// Dzięki temu uwzględnia np. to, że czynsz schodzi zawsze 10. dnia.
function makeForecast({ current, past, extra, salary, items, now }) {
  const spent = sum(current.items)
  const base = { spent, daysLeft: current.length - 1 - current.today, periods: past.length }
  if (!items.length) return { ...base, status: 'no-data' }
  const idle = dayDiff(items.at(-1).d, now)
  if (idle > STALE_DAYS) return { ...base, status: 'stale', idle }
  if (past.length < 2) return { ...base, status: 'learning' }

  const tails = past
    .map((p) => sum(p.items.filter((e) => e.day > current.today)))
    .sort((a, b) => a - b)
  const trim = tails.length >= 5 ? 1 : 0
  const fixed = spent + extra
  const expected = fixed + median(tails)
  return {
    ...base,
    status: 'ok',
    expected,
    low: fixed + tails[trim],
    high: fixed + tails[tails.length - 1 - trim],
    left: salary > 0 ? salary - expected : null,
  }
}

// ── Spostrzeżenia ─────────────────────────────────────────────

function categoryChanges({ current, past, scale }) {
  if (past.length < 2 || current.today < 5) return []
  const toDate = (p, cat) => sum(p.items.filter((e) => e.category === cat && e.day <= current.today))
  const cats = new Set([...current.items, ...past.flatMap((p) => p.items)].map((e) => e.category))
  return [...cats]
    .filter((cat) => cat !== 'other')
    .map((cat) => {
      const usual = median(past.map((p) => toDate(p, cat)))
      const spent = toDate(current, cat)
      return { category: cat, spent, usual, diff: spent - usual }
    })
    .filter((c) => c.usual > 0 && Math.abs(c.diff) >= c.usual * 0.3 && Math.abs(c.diff) >= scale * 0.03)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
}

function unusualExpenses({ current, past, scale, repeatingIds }) {
  const history = past.flatMap((p) => p.items)
  return current.items
    .filter((e) => e.amount >= scale * 0.03 && !repeatingIds.has(e.id))
    .map((e) => {
      const shop = history.filter((h) => h.key === e.key).map((h) => h.amount)
      if (shop.length >= 4) return { ...e, usual: median(shop), basis: 'shop' }
      const cat = history.filter((h) => h.category === e.category).map((h) => h.amount)
      return cat.length >= 10 ? { ...e, usual: median(cat), basis: 'category' } : null
    })
    .filter((e) => e && e.amount >= e.usual * (e.basis === 'shop' ? 3 : 5))
    .sort((a, b) => b.amount - a.amount)
}

function doubleCharges({ current, past, scale }) {
  const seen = new Map()
  const out = []
  for (const e of [...(past[0]?.items || []), ...current.items]) {
    if (EVERYDAY.has(e.category) || e.amount < scale * 0.005) continue
    const id = `${e.key}|${e.amount}|${e.d.toDateString()}`
    if (seen.has(id)) out.push(e)
    seen.set(id, e)
  }
  return out
}

function budgetRisks({ current, past, budgets }) {
  return Object.entries(budgets || {})
    .filter(([, limit]) => limit > 0)
    .map(([category, limit]) => {
      const spent = sum(current.items.filter((e) => e.category === category))
      const rest = past.length < 2 ? 0
        : median(past.map((p) => sum(p.items.filter((e) => e.category === category && e.day > current.today))))
      return { category, limit, spent, expected: spent + rest, over: spent > limit }
    })
    .filter((b) => b.expected > b.limit * 1.05)
    .sort((a, b) => (b.expected - b.limit) - (a.expected - a.limit))
}

export function analyze({ expenses = [], recurring = [], salary = 0, salaryDay = 1, budgets = {}, now = new Date() }) {
  const { items, current, past } = splitPeriods(expenses, now, salaryDay)
  // Skala do odsiewania drobiazgów: niezależna od waluty i poziomu zarobków
  const scale = median(past.map((p) => sum(p.items))) || salary || sum(current.items)
  const repeating = findRepeating(items, now)
  const repeatingIds = new Set(repeating.flatMap((r) => r.ids))
  const { extra } = splitRecurring(recurring, current, past, now, repeatingIds)
  const ctx = { current, past, scale, repeatingIds, budgets }

  return {
    forecast: makeForecast({ current, past, extra, salary, items, now }),
    repeating,
    repeatingYearly: repeating.reduce((s, r) => s + r.yearly, 0),
    raised: repeating.filter((r) => r.raisedFrom),
    recurringExtra: extra,
    changes: categoryChanges(ctx),
    unusual: unusualExpenses(ctx),
    doubles: doubleCharges(ctx),
    budgetRisks: budgetRisks(ctx),
    periods: { current, past },
  }
}

// ── Podsumowanie do wklejenia w dowolnym czacie AI ────────────
// Tylko sumy: bez imienia, nazw sklepów, nazw celów i pojedynczych transakcji.
export function buildAiSummary({ analysis, salary, goals = [], budgets = {}, categoryName, format }) {
  const { forecast, periods, repeating, repeatingYearly, recurringExtra } = analysis
  const shown = [periods.current, ...periods.past.slice(0, 3)]
  const cats = [...new Set(shown.flatMap((p) => p.items.map((e) => e.category)))]
  const of = (p, cat) => sum(p.items.filter((e) => e.category === cat))
  cats.sort((a, b) => sum(shown.flatMap((p) => p.items.filter((e) => e.category === b))) - sum(shown.flatMap((p) => p.items.filter((e) => e.category === a))))

  const heads = shown.map((_, i) => (i === 0 ? 'teraz' : i === 1 ? 'poprzedni' : `${i} okresy temu`))
  const lines = [
    'Przeanalizuj mój domowy budżet. Napisz po polsku, konkretnie i krótko:',
    '1. co wyróżnia się w tym miesiącu, 2. gdzie realnie mogę oszczędzić i ile, 3. jeden krok na najbliższy tydzień.',
    'Opieraj się tylko na liczbach poniżej. Jeśli czegoś brakuje, zapytaj.',
    '',
    `Miesięczny dochód: ${salary > 0 ? format(salary) : 'nie podano'}`,
    `Bieżący okres: dzień ${periods.current.today + 1} z ${periods.current.length}`,
    `Wydane do dziś: ${format(forecast.spent)}`,
  ]
  if (forecast.status === 'ok') lines.push(`Prognoza na koniec okresu: ${format(forecast.expected)} (od ${format(forecast.low)} do ${format(forecast.high)})`)
  if (recurringExtra > 0) lines.push(`Stałe płatności poza tabelą: ${format(recurringExtra)} miesięcznie`)
  if (repeating.length) lines.push(`Powtarzalne płatności (już w tabeli): ${repeating.length}, razem ${format(repeatingYearly / 12)} miesięcznie`)

  if (cats.length) {
    lines.push('', `Wydatki według kategorii (${heads.join(' | ')}):`)
    for (const cat of cats) {
      const limit = budgets?.[cat] ? `, limit ${format(budgets[cat])}` : ''
      lines.push(`- ${categoryName(cat)}: ${shown.map((p) => format(of(p, cat))).join(' | ')}${limit}`)
    }
  }
  const open = goals.filter((g) => g.targetAmount > g.currentAmount)
  if (open.length) {
    lines.push('', 'Cele oszczędnościowe:')
    open.forEach((g, i) => lines.push(`- Cel ${i + 1}: ${format(g.currentAmount)} z ${format(g.targetAmount)}`))
  }
  return lines.join('\n')
}
