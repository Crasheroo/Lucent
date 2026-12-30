// Łączenie danych z telefonu i z chmury (scalanie trójstronne).
// `base` to odcisk danych z ostatniej udanej synchronizacji. Dzięki niemu wiadomo,
// co zmieniło się lokalnie: takie zmiany wygrywają, a reszta przychodzi z chmury.

const LISTS = {
  expenses:         (e) => e.id,
  incomes:          (e) => e.id,
  recurring:        (e) => e.id,
  goals:            (e) => e.id,
  customCategories: (e) => e.id,
  workEntries:      (e) => e.id,
  monthlySalaries:  (e) => `${e.year}-${e.month}`,
}
const MAPS = ['categoryBudgets']
const OBJECTS = ['profile', 'settings', 'taxProfile']

export const SYNC_KEYS = [...Object.keys(LISTS), ...MAPS, ...OBJECTS]

// Postgres (jsonb) zmienia kolejność kluczy, dlatego przed porównaniem je sortujemy
function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort()
      .filter((k) => value[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${stable(value[k])}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

function hash(value) {
  const s = stable(value)
  let a = 5381, b = 52711
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    a = (a * 33) ^ c
    b = (b * 31) ^ c
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36)
}

export const sameData = (a, b) => stable(a) === stable(b)

export function makeBase(data) {
  const base = {}
  for (const [key, idOf] of Object.entries(LISTS)) {
    base[key] = Object.fromEntries((data[key] || []).map((item) => [idOf(item), hash(item)]))
  }
  for (const key of MAPS) {
    base[key] = Object.fromEntries(Object.entries(data[key] || {}).map(([k, v]) => [k, hash(v)]))
  }
  for (const key of OBJECTS) if (data[key]) base[key] = hash(data[key])
  return base
}

// Zwraca wersję, która ma zostać (undefined = usunięte)
function pick(local, cloud, baseHash) {
  const localHash = local === undefined ? undefined : hash(local)
  return localHash === baseHash ? cloud : local
}

function mergeList(local = [], cloud = [], base = {}, idOf) {
  const cloudById = new Map(cloud.map((item) => [idOf(item), item]))
  const seen = new Set()
  const out = []
  let added = false
  for (const item of local) {
    const id = idOf(item)
    if (seen.has(id)) continue
    seen.add(id)
    const kept = pick(item, cloudById.get(id), base[id])
    if (kept !== undefined) out.push(kept)
  }
  for (const item of cloud) {
    const id = idOf(item)
    if (seen.has(id)) continue
    seen.add(id)
    const kept = pick(undefined, item, base[id])
    if (kept !== undefined) { out.push(kept); added = true }
  }
  if (added && out.every((item) => item.date)) {
    out.sort((a, b) => new Date(b.date) - new Date(a.date))
  }
  return out
}

function mergeMap(local = {}, cloud = {}, base = {}) {
  const out = {}
  for (const key of new Set([...Object.keys(local), ...Object.keys(cloud)])) {
    const kept = pick(local[key], cloud[key], base[key])
    if (kept !== undefined) out[key] = kept
  }
  return out
}

export function mergeSyncData(local, cloud, base) {
  const b = base || {}
  const out = {}
  // Klucza nie ma w chmurze, gdy baza nie ma jeszcze nowej kolumny. Zostają dane lokalne.
  for (const [key, idOf] of Object.entries(LISTS)) {
    out[key] = cloud[key] === undefined ? (local[key] || []) : mergeList(local[key], cloud[key], b[key], idOf)
  }
  for (const key of MAPS) {
    out[key] = cloud[key] === undefined ? (local[key] || {}) : mergeMap(local[key], cloud[key], b[key])
  }
  for (const key of OBJECTS) {
    const cloudValue = cloud[key]
    const cloudEmpty = !cloudValue || Object.keys(cloudValue).length === 0
    if (cloudEmpty) out[key] = local[key]
    else if (!b[key]) out[key] = firstMerge(key, local[key], cloudValue)
    else out[key] = pick(local[key], cloudValue, b[key])
  }
  return out
}

// Pierwsze logowanie na tym urządzeniu: konto ma pierwszeństwo, jeśli jest już skonfigurowane
function firstMerge(key, local, cloud) {
  if (key === 'profile') return cloud.setupDone || !local?.setupDone ? cloud : local
  if (key === 'taxProfile') return cloud.gross ? cloud : local
  return cloud
}
