import { supabase } from './supabase.js'
import useStore from '../store/useStore.js'
import { SYNC_KEYS, makeBase, mergeSyncData, sameData } from './syncMerge.js'

// ── Validation (same rules as the Firebase sync) ─────────────────────
const isValidId   = (v) => typeof v === 'string' && v.length > 0
const isValidNum  = (v) => typeof v === 'number' && isFinite(v) && v >= 0
const isValidDate = (v) => typeof v === 'string' && !isNaN(new Date(v).getTime())
const isValidStr  = (v) => typeof v === 'string'

function filterExpenses(arr) {
  if (!Array.isArray(arr)) return []
  return arr.filter(e =>
    e && typeof e === 'object' &&
    isValidId(e.id) && isValidNum(e.amount) && isValidDate(e.date) && isValidStr(e.category)
  )
}
function filterRecurring(arr) {
  if (!Array.isArray(arr)) return []
  return arr.filter(r =>
    r && typeof r === 'object' && isValidId(r.id) && isValidNum(r.amount) && isValidStr(r.name)
  )
}
function filterGoals(arr) {
  if (!Array.isArray(arr)) return []
  return arr.filter(g =>
    g && typeof g === 'object' && isValidId(g.id) && isValidNum(g.targetAmount) && isValidStr(g.name)
  )
}
function filterCustomCategories(arr) {
  if (!Array.isArray(arr)) return []
  return arr.filter(c =>
    c && typeof c === 'object' && isValidId(c.id) && isValidStr(c.label)
  )
}

function filterWorkEntries(arr) {
  if (!Array.isArray(arr)) return []
  return arr.filter(w =>
    w && typeof w === 'object' && isValidId(w.id) && isValidDate(w.date) && isValidNum(Number(w.hours))
  )
}

export function validateCloudData(raw) {
  if (!raw || typeof raw !== 'object') return {}
  const out = {
    expenses:         filterExpenses(raw.expenses),
    incomes:          Array.isArray(raw.incomes) ? raw.incomes : [],
    recurring:        filterRecurring(raw.recurring),
    goals:            filterGoals(raw.goals),
    monthlySalaries:  Array.isArray(raw.monthlySalaries) ? raw.monthlySalaries : [],
    categoryBudgets:  (raw.categoryBudgets && typeof raw.categoryBudgets === 'object') ? raw.categoryBudgets : {},
    customCategories: filterCustomCategories(raw.customCategories),
  }
  // Only include profile/settings if valid — avoids overwriting store defaults with undefined
  if (raw.profile && typeof raw.profile === 'object') out.profile = raw.profile
  if (raw.settings && typeof raw.settings === 'object') out.settings = withoutSecrets(raw.settings)
  // Starsza baza nie ma tych kolumn: wtedy zostają dane lokalne
  if (raw.workEntries !== undefined) out.workEntries = filterWorkEntries(raw.workEntries)
  if (raw.taxProfile && typeof raw.taxProfile === 'object') out.taxProfile = raw.taxProfile
  return out
}

// ── Dane, które trafiają do chmury ───────────────────────────────────
// Klucz API zostaje wyłącznie na urządzeniu
function withoutSecrets(settings = {}) {
  const { geminiApiKey, ...rest } = settings
  return rest
}

export function extractSyncData(state) {
  const out = {}
  for (const key of SYNC_KEYS) out[key] = state[key]
  out.settings = withoutSecrets(state.settings)
  return out
}

// ── Cloud I/O ─────────────────────────────────────────────────────────
const COLUMNS = {
  profile:          'profile',
  expenses:         'expenses',
  incomes:          'incomes',
  recurring:        'recurring',
  goals:            'goals',
  monthlySalaries:  'monthly_salaries',
  categoryBudgets:  'category_budgets',
  customCategories: 'custom_categories',
  settings:         'settings',
  workEntries:      'work_entries',
  taxProfile:       'tax_profile',
}
const NEW_COLUMNS = ['workEntries', 'taxProfile'] // migracja 002

async function downloadUserData(uid) {
  const { data, error } = await supabase
    .from('user_data')
    .select('*')
    .eq('id', uid)
    .maybeSingle()       // returns null instead of error when no row exists

  if (error) throw error
  if (!data) return null
  return {
    raw: Object.fromEntries(Object.entries(COLUMNS).map(([key, column]) => [key, data[column]])),
    version: data.updated_at,
  }
}

async function upsertUserData(uid, data, keys) {
  const row = { id: uid }
  for (const key of keys) if (data[key] !== undefined) row[COLUMNS[key]] = data[key]
  const { data: saved, error } = await supabase
    .from('user_data')
    .upsert(row, { onConflict: 'id' })
    .select('updated_at')
    .single()
  return { version: saved?.updated_at, error }
}

async function uploadUserData(uid, data) {
  const keys = Object.keys(COLUMNS)
  const { version, error } = await upsertUserData(uid, data, keys)
  if (!error) return { keys, version }
  // PGRST204 = brak kolumny. Bez migracji 002 wysyłamy resztę danych.
  if (error.code !== 'PGRST204') throw error
  const oldKeys = keys.filter((k) => !NEW_COLUMNS.includes(k))
  const retry = await upsertUserData(uid, data, oldKeys)
  if (retry.error) throw retry.error
  return { keys: oldKeys, version: retry.version }
}

// ── Synchronizacja: pobierz, połącz, wyślij ───────────────────────────
let queue = Promise.resolve()

export function syncNow(uid) {
  const run = queue.then(() => runSync(uid))
  queue = run.catch(() => {})
  return run
}

// Szybka ścieżka: jeśli chmura nie zmieniła się od ostatniej synchronizacji, wysyła tylko
// zmienione kolumny i niczego nie pobiera. Zwraca false, gdy potrzebna jest pełna synchronizacja.
async function trySyncWithoutDownload(uid) {
  const { syncOwner, syncBase, syncVersion, ...state } = useStore.getState()
  if (syncOwner !== uid || !syncBase || !syncVersion) return false

  const data = extractSyncData(state)
  const localBase = makeBase(data)
  const keys = Object.keys(COLUMNS).filter((k) => !sameData(localBase[k], syncBase[k]))

  if (!keys.length) {
    const { data: row, error } = await supabase
      .from('user_data').select('updated_at').eq('id', uid).maybeSingle()
    if (error) throw error
    return row?.updated_at === syncVersion
  }

  // Warunek na updated_at: zapis się nie uda, jeśli inne urządzenie było szybsze
  const patch = Object.fromEntries(keys.map((k) => [COLUMNS[k], data[k]]))
  const { data: saved, error } = await supabase
    .from('user_data').update(patch).eq('id', uid).eq('updated_at', syncVersion).select('updated_at')
  if (error) {
    if (error.code === 'PGRST204') return false
    throw error
  }
  if (!saved?.length) return false

  const current = useStore.getState()
  if (current.user?.uid === uid && current.syncOwner === uid) {
    const uploaded = Object.fromEntries(keys.map((k) => [k, localBase[k]]))
    useStore.setState({ syncBase: { ...syncBase, ...uploaded }, syncVersion: saved[0].updated_at })
  }
  return true
}

async function runSync(uid) {
  if (await trySyncWithoutDownload(uid)) return

  const cloud = await downloadUserData(uid)
  const raw = cloud?.raw

  // W trakcie pobierania użytkownik mógł się wylogować albo zmienić konto
  const state = useStore.getState()
  if (state.user?.uid !== uid) return

  const base = state.syncOwner === uid ? state.syncBase : null
  let next = extractSyncData(state)
  if (raw) {
    next = mergeSyncData(next, validateCloudData(raw), base)
    const { geminiApiKey } = state.settings || {}
    // Tylko to, co się różni: inaczej każda synchronizacja wywoływałaby następną
    const current = extractSyncData(state)
    const patch = Object.fromEntries(Object.entries(next).filter(([k, v]) => !sameData(v, current[k])))
    if (patch.settings && geminiApiKey) patch.settings = { ...patch.settings, geminiApiKey }
    useStore.setState({ ...patch, syncOwner: uid })
  }

  const changed = !raw || Object.keys(COLUMNS).some((k) => raw[k] !== undefined && !sameData(next[k], raw[k]))
  const { keys: inCloud, version } = changed
    ? await uploadUserData(uid, next)
    : { keys: Object.keys(COLUMNS).filter((k) => raw[k] !== undefined), version: cloud.version }

  if (useStore.getState().user?.uid === uid) {
    useStore.setState({ syncOwner: uid, syncBase: makeBase(only(next, inCloud)), syncVersion: version })
  }
}

const only = (data, keys) => Object.fromEntries(keys.map((k) => [k, data[k]]))

// Czy na urządzeniu są zmiany, których nie ma jeszcze w chmurze
export function hasUnsyncedChanges() {
  const state = useStore.getState()
  if (!state.syncBase) return true
  const local = extractSyncData(state)
  if (!state.syncBase.taxProfile && !local.taxProfile?.gross) delete local.taxProfile
  return !sameData(makeBase(local), state.syncBase)
}

// Usuwa konto razem z danymi w chmurze (funkcja z migracji 003)
export async function deleteAccount() {
  const { error } = await supabase.rpc('delete_own_account')
  if (error) throw error
  await supabase.auth.signOut({ scope: 'local' })
}
