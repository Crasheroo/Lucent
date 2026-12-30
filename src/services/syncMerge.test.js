import { describe, it, expect } from 'vitest'
import { makeBase, mergeSyncData } from './syncMerge.js'

const exp = (id, amount = 1) => ({ id, amount, date: '2026-12-20T10:00:00.000Z', category: 'food' })
const data = (expenses, extra = {}) => ({
  expenses, incomes: [], recurring: [], goals: [], customCategories: [], workEntries: [],
  monthlySalaries: [], categoryBudgets: {},
  profile: { name: 'A', setupDone: true }, settings: { theme: 'dark' }, taxProfile: { gross: 0, deductions: [] },
  ...extra,
})
const ids = (d) => d.expenses.map((e) => e.id).sort()

describe('mergeSyncData', () => {
  it('przy pierwszym logowaniu zachowuje dane lokalne i z chmury', () => {
    expect(ids(mergeSyncData(data([exp('local')]), data([exp('cloud')]), null))).toEqual(['cloud', 'local'])
  })
  it('zachowuje wydatek dodany offline', () => {
    const synced = data([exp('a')])
    expect(ids(mergeSyncData(data([exp('new'), exp('a')]), synced, makeBase(synced)))).toEqual(['a', 'new'])
  })
  it('usuwa lokalnie to, co usunięto na innym urządzeniu', () => {
    const synced = data([exp('a'), exp('b')])
    expect(ids(mergeSyncData(synced, data([exp('a')]), makeBase(synced)))).toEqual(['a'])
  })
  it('nie przywraca z chmury wydatku usuniętego offline', () => {
    const synced = data([exp('a'), exp('b')])
    expect(ids(mergeSyncData(data([exp('a')]), synced, makeBase(synced)))).toEqual(['a'])
  })
  it('bierze edycję z urządzenia, na którym ją zrobiono', () => {
    const synced = data([exp('a', 1), exp('b', 1)])
    const out = mergeSyncData(data([exp('a', 5), exp('b', 1)]), data([exp('a', 1), exp('b', 7)]), makeBase(synced))
    expect(Object.fromEntries(out.expenses.map((e) => [e.id, e.amount]))).toEqual({ a: 5, b: 7 })
  })
  it('kolejność kluczy z bazy nie udaje zmiany', () => {
    const synced = data([exp('a')])
    const reordered = { category: 'food', date: '2026-12-20T10:00:00.000Z', amount: 1, id: 'a' }
    expect(ids(mergeSyncData(data([reordered]), data([]), makeBase(synced)))).toEqual([])
  })
  it('zostawia godziny pracy, gdy chmura nie ma jeszcze tej kolumny', () => {
    const cloud = data([]); delete cloud.workEntries
    const local = data([], { workEntries: [{ id: 'w', date: '2026-12-20', hours: 8 }] })
    expect(mergeSyncData(local, cloud, makeBase(local)).workEntries).toHaveLength(1)
  })
  it('łączy budżety kategorii po kluczach', () => {
    const synced = data([], { categoryBudgets: { food: 100, travel: 50 } })
    const local = data([], { categoryBudgets: { food: 200, travel: 50 } })
    const cloud = data([], { categoryBudgets: { food: 100, health: 30 } })
    expect(mergeSyncData(local, cloud, makeBase(synced)).categoryBudgets).toEqual({ food: 200, health: 30 })
  })
})
