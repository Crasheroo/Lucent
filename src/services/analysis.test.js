import { describe, it, expect } from 'vitest'
import { analyze, buildAiSummary, recurringTotals } from './analysis.js'
import { generateSavingsAdvice } from './savingsAdvisor.js'
import { getPastPayPeriod } from '../utils/payPeriod.js'

let n = 0
const exp = (y, m, d, amount, description, category = 'shopping') =>
  ({ id: `e${n++}`, amount, description, category, date: new Date(y, m - 1, d, 12).toISOString() })
const NOW = new Date(2026, 11, 15, 14)

// Pół roku zwykłego życia: czynsz 10., zakupy co 3 dni, Netflix 20.
function history({ until = 15 } = {}) {
  const list = []
  for (let m = 6; m <= 12; m++) {
    const last = m === 12 ? until : 30
    if (last >= 10) list.push(exp(2026, m, 10, 1500, 'Czynsz Kowalski', 'utilities'))
    for (let d = 1; d <= last; d += 3) list.push(exp(2026, m, d, 80 + ((d * m) % 7) * 5, `BIEDRONKA ${d * 7}`, 'food'))
    if (last >= 20) list.push(exp(2026, m, 20, 43, 'NETFLIX.COM', 'subscriptions'))
  }
  return list
}

describe('okresy', () => {
  it('31. dnia nie gubi ani nie dubluje miesięcy', () => {
    const months = [1, 2, 3, 4, 5].map((i) => getPastPayPeriod(new Date(2026, 11, 31), 1, i).start.getMonth() + 1)
    expect(months).toEqual([11, 10, 9, 8, 7])
  })
  it('działa dla wypłaty 25. dnia', () => {
    const p = getPastPayPeriod(new Date(2026, 2, 3), 25, 1)
    expect([p.start.getMonth() + 1, p.start.getDate(), p.end.getDate()]).toEqual([1, 25, 24])
  })
})

describe('prognoza', () => {
  it('trafia w realną sumę miesiąca (próba na danych, których nie widziała)', () => {
    for (const day of [5, 9, 12, 15, 22]) {
      const real = history({ until: 30 }).filter((e) => new Date(e.date).getMonth() === 11).reduce((s, e) => s + e.amount, 0)
      const { forecast } = analyze({ expenses: history({ until: day }), salary: 6000, now: new Date(2026, 11, day, 14) })
      expect(forecast.status).toBe('ok')
      expect(Math.abs(forecast.expected - real) / real).toBeLessThan(0.05)
      expect(forecast.low).toBeLessThanOrEqual(forecast.expected)
      expect(forecast.high).toBeGreaterThanOrEqual(forecast.expected)
    }
  })
  it('milczy, gdy historia jest za krótka albo dane są nieaktualne', () => {
    expect(analyze({ expenses: [exp(2026, 12, 14, 50, 'A')], now: NOW }).forecast.status).toBe('learning')
    expect(analyze({ expenses: history({ until: 1 }), now: new Date(2026, 11, 28) }).forecast.status).toBe('stale')
    expect(analyze({ expenses: [], now: NOW }).forecast.status).toBe('no-data')
  })
  it('nie liczy podwójnie stałej płatności, która jest też w wydatkach', () => {
    const recurring = [{ id: 'r', name: 'Czynsz', amount: 1500, frequency: 'monthly', active: true }]
    const a = analyze({ expenses: history(), recurring, salary: 6000, now: NOW })
    const b = analyze({ expenses: history(), salary: 6000, now: NOW })
    expect(a.forecast.expected).toBeCloseTo(b.forecast.expected)
  })
})

describe('stałe płatności a wydatki', () => {
  it('przypadkowo zgodna kwota nie oznacza podwójnego liczenia', () => {
    const recurring = [{ id: 'r', name: 'Internet', amount: 65, frequency: 'monthly', active: true }]
    expect(recurringTotals({ expenses: [...history(), exp(2026, 12, 3, 65, 'Kwiaciarnia')], recurring, now: NOW })).toEqual({ pending: 65, extra: 65 })
  })
  it('czynsz zapisany jako wydatek nie jest doliczany drugi raz', () => {
    const recurring = [{ id: 'r', name: 'Czynsz', amount: 1500, frequency: 'monthly', active: true }]
    expect(recurringTotals({ expenses: history(), recurring, now: NOW })).toEqual({ pending: 0, extra: 0 })
    // przed 10. dniem czynsz jeszcze nie zszedł, więc wciąż czeka
    expect(recurringTotals({ expenses: history({ until: 5 }), recurring, now: new Date(2026, 11, 5, 14) })).toEqual({ pending: 1500, extra: 0 })
  })
})

describe('powtarzalne płatności', () => {
  it('znajduje czynsz i Netflix, ale nie zakupy spożywcze', () => {
    expect(analyze({ expenses: history(), now: NOW }).repeating.map((r) => r.name)).toEqual(['Czynsz Kowalski', 'NETFLIX.COM'])
  })
  it('wykrywa podwyżkę', () => {
    const list = [8, 9, 10, 11].map((m) => exp(2026, m, 20, m === 11 ? 49 : 43, 'NETFLIX.COM', 'subscriptions'))
    expect(analyze({ expenses: list, now: NOW }).raised[0]).toMatchObject({ raisedFrom: 43, amount: 49 })
  })
  it('zmienny rachunek to nie podwyżka', () => {
    const list = [[8, 120], [9, 150], [10, 135], [11, 160]].map(([m, a]) => exp(2026, m, 12, a, 'PGE Obrót', 'utilities'))
    const r = analyze({ expenses: list, now: NOW })
    expect(r.repeating).toHaveLength(1)
    expect(r.raised).toHaveLength(0)
  })
  it('rozdziela dwie usługi u jednego sprzedawcy', () => {
    const list = [9, 10, 11].flatMap((m) => [exp(2026, m, 5, 8.99, 'GOOGLE PLAY', 'subscriptions'), exp(2026, m, 18, 46.99, 'GOOGLE PLAY', 'subscriptions')])
    expect(analyze({ expenses: list, now: NOW }).repeating.map((r) => r.amount)).toEqual([46.99, 8.99])
  })
  it('pomija anulowane i zna roczne', () => {
    const old = [3, 4, 5, 6].map((m) => exp(2026, m, 3, 30, 'Stara usługa', 'subscriptions'))
    const yearly = [exp(2025, 3, 10, 200, 'Domena XYZ'), exp(2026, 3, 11, 200, 'Domena XYZ')]
    const r = analyze({ expenses: [...old, ...yearly], now: NOW }).repeating
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ every: 'yearly', yearly: 200 })
  })
})

describe('spostrzeżenia', () => {
  it('nietypowy wydatek tak, zwykłe zakupy nie', () => {
    const { unusual } = analyze({ expenses: [...history(), exp(2026, 12, 14, 900, 'BIEDRONKA 5', 'food')], now: NOW })
    expect(unusual.map((e) => e.amount)).toEqual([900])
  })
  it('podwójne obciążenie tak, dwa bilety tego samego dnia nie', () => {
    const extra = [exp(2026, 12, 12, 199, 'Sklep XYZ'), exp(2026, 12, 12, 199, 'Sklep XYZ'), exp(2026, 12, 12, 60, 'MPK', 'transport'), exp(2026, 12, 12, 60, 'MPK', 'transport')]
    expect(analyze({ expenses: [...history(), ...extra], now: NOW }).doubles.map((e) => e.description)).toEqual(['Sklep XYZ'])
  })
  it('porównuje kategorię z tym samym dniem poprzednich miesięcy', () => {
    const { changes } = analyze({ expenses: [...history(), exp(2026, 12, 13, 600, 'Targ', 'food')], now: NOW })
    expect(changes[0].category).toBe('food')
    expect(changes[0].diff).toBeGreaterThan(500)
    expect(analyze({ expenses: history(), now: NOW }).changes).toEqual([])
  })
  it('ostrzega o limicie, zanim zostanie przekroczony', () => {
    const [risk] = analyze({ expenses: history(), budgets: { food: 700 }, now: NOW }).budgetRisks
    expect(risk.over).toBe(false)
    expect(risk.expected).toBeGreaterThan(700)
  })
})

describe('porady', () => {
  it('jednorazowy zakup nie staje się kosztem miesięcznym', () => {
    const { periods } = analyze({ expenses: [...history(), exp(2026, 8, 5, 3000, 'Laptop', 'shopping')], now: NOW })
    const advice = generateSavingsAdvice({ past: periods.past, salary: 6000 })
    expect(advice.recommendations.find((r) => r.catId === 'shopping')).toBeUndefined()
  })
  it('nie namawia do cięcia zdrowia i rachunków w normie', () => {
    const health = [6, 7, 8, 9, 10, 11].map((m) => exp(2026, m, 7, 150, 'Apteka', 'health'))
    const { periods } = analyze({ expenses: [...history(), ...health], now: NOW })
    const cats = generateSavingsAdvice({ past: periods.past, salary: 9000 }).recommendations.map((r) => r.catId)
    expect(cats).not.toContain('health')
    expect(cats).not.toContain('utilities')
  })
})

describe('podsumowanie do AI', () => {
  it('zawiera sumy, a nie nazwy sklepów, celów i imię', () => {
    const analysis = analyze({ expenses: history(), salary: 6000, now: NOW })
    const text = buildAiSummary({
      analysis, salary: 6000, goals: [{ name: 'Ślub z Anną', targetAmount: 5000, currentAmount: 1000 }],
      budgets: { food: 700 }, categoryName: (c) => ({ food: 'Jedzenie' }[c] || c), format: (v) => `${v.toFixed(2)} zł`,
    })
    expect(text).toContain('Jedzenie: ')
    expect(text).toContain('limit 700.00 zł')
    expect(text).toContain('Cel 1: 1000.00 zł z 5000.00 zł')
    expect(text).not.toMatch(/biedronka|netflix|kowalski|ann/i)
  })
})
