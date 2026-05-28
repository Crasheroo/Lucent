const STANDARD_CATS = new Set([
  'food', 'restaurants', 'transport', 'entertainment', 'subscriptions',
  'shopping', 'health', 'utilities', 'fitness', 'education', 'travel', 'other',
])

const CAT_NORMALIZE = {
  'jedzenie': 'food', 'spożywcze': 'food', 'supermarket': 'food', 'sklep spożywczy': 'food',
  'restauracje': 'restaurants', 'jedzenie na mieście': 'restaurants', 'gastronomia': 'restaurants',
  'transport': 'transport', 'paliwo': 'transport', 'komunikacja': 'transport',
  'rozrywka': 'entertainment', 'entertainment': 'entertainment',
  'subskrypcje': 'subscriptions', 'streaming': 'subscriptions',
  'zakupy': 'shopping', 'odzież': 'shopping', 'elektronika': 'shopping',
  'zdrowie': 'health', 'apteka': 'health', 'lekarz': 'health',
  'rachunki': 'utilities', 'media': 'utilities', 'czynsz': 'utilities',
  'wynajem': 'utilities', 'podatki': 'utilities', 'zus': 'utilities',
  'ubezpieczenie': 'utilities', 'składki': 'utilities',
  'fitness': 'fitness', 'siłownia': 'fitness', 'sport': 'fitness',
  'edukacja': 'education', 'szkolenia': 'education',
  'podróże': 'travel', 'wakacje': 'travel', 'hotel': 'travel',
  'inne': 'other', 'nieznane': 'other', 'przelew': 'other',
}

const AI_CAT_ICONS = ['🏷️', '🎁', '🎮', '💇', '☕', '🎨', '🔧', '🎵', '⚽', '🌿', '👗', '🐾', '💰', '🏠', '🐶', '🧴', '🍕', '🧸', '🚴', '🌊']
const AI_CAT_COLORS = ['#0a84ff', '#30d158', '#ff9f0a', '#bf5af2', '#5ac8fa', '#ff6b35', '#ffd60a', '#64d2ff', '#ff375f', '#34c759']

function slugify(label) {
  return 'ai_' + label.toLowerCase()
    .replace(/ą/g, 'a').replace(/ę/g, 'e').replace(/ó/g, 'o').replace(/ś/g, 's')
    .replace(/ł/g, 'l').replace(/ż/g, 'z').replace(/ź/g, 'z').replace(/ć/g, 'c')
    .replace(/ń/g, 'n').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
}

// Returns the standard category ID if it matches, or null if it's a new category name
function resolveStandardCat(raw) {
  if (!raw) return 'other'
  const s = raw.toLowerCase().trim()
  if (STANDARD_CATS.has(s)) return s
  return CAT_NORMALIZE[s] || null
}

function buildPrompt(items) {
  return `Kategoryzuj transakcje bankowe. Odpowiedź TYLKO JSON.
Kategorie: food(sklep spożywczy/Biedronka/Lidl), restaurants(restauracje/Wolt/Pyszne), transport(paliwo/PKP/Uber/parking), entertainment(kino/gry/bilety), subscriptions(Netflix/Spotify/Adobe/subskrypcje), shopping(Allegro/odzież/elektronika), health(apteka/lekarz/drogeria), utilities(czynsz/prąd/telefon/ZUS), fitness(siłownia/sport), education(kursy/szkoła), travel(hotel/lot), other(przelew do osoby/imię+nazwisko)
Nieznana→polska nazwa max 2 słowa. Imię+Nazwisko→"other".
${JSON.stringify(items)}
Format: [{"id":0,"cat":"food"},...]`
}

// Discover which model is actually available for this API key — cached per key
const _modelCache = {}

async function discoverModel(apiKey, signal) {
  if (_modelCache[apiKey]) return _modelCache[apiKey]

  for (const version of ['v1beta', 'v1']) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/${version}/models?key=${apiKey}`,
        { signal }
      )
      if (!res.ok) continue
      const { models = [] } = await res.json()
      const usable = models
        .filter(m => m.supportedGenerationMethods?.includes('generateContent'))
        .filter(m => !m.name.includes('embedding') && !m.name.includes('aqa') && !m.name.includes('vision'))
        .sort((a, b) => {
          const score = n => n.includes('flash') ? (n.includes('2') ? 3 : 2) : 1
          return score(b.name) - score(a.name)
        })
      if (usable.length > 0) {
        const chosen = { version, name: usable[0].name.replace('models/', '') }
        _modelCache[apiKey] = chosen
        return chosen
      }
    } catch (e) {
      if (e?.name === 'AbortError') throw e
    }
  }
  throw new Error('Brak dostępnych modeli Gemini dla tego klucza API')
}

function extractJsonArray(text) {
  const stripped = text.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim()

  // 1. Kompletna tablica
  const arrayMatch = stripped.match(/\[[\s\S]*\]/)
  if (arrayMatch) {
    try { return JSON.parse(arrayMatch[0]) } catch {}
  }

  // 2. Tablica zagnieżdżona w obiekcie: {"results":[...]}
  const objMatch = stripped.match(/\{[\s\S]*\}/)
  if (objMatch) {
    try {
      const obj = JSON.parse(objMatch[0])
      const arr = Object.values(obj).find(v => Array.isArray(v))
      if (arr) return arr
    } catch {}
  }

  // 3. Obcięta tablica — usuń ostatni niepełny obiekt i domknij
  const startIdx = stripped.indexOf('[')
  if (startIdx !== -1) {
    let partial = stripped.slice(startIdx)
    partial = partial.replace(/,\s*\{[^}]*$/, '') // usuń urwany ostatni obiekt
    partial = partial.replace(/,\s*$/, '')         // usuń trailing comma
    if (!partial.trimEnd().endsWith(']')) partial = partial.trimEnd() + ']'
    try { return JSON.parse(partial) } catch {}
  }

  return null
}

async function callGemini(items, apiKey, signal, attempt = 0) {
  const { version, name } = await discoverModel(apiKey, signal)
  const res = await fetch(
    `https://generativelanguage.googleapis.com/${version}/models/${name}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: buildPrompt(items) }] }],
        generationConfig: { temperature: 0, maxOutputTokens: 4096 },
      }),
      signal,
    }
  )
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    const status = res.status
    const msg = err?.error?.message || err?.error?.status || `HTTP ${status}`
    if (msg.includes('limit: 0')) {
      throw new Error('Limit API = 0. Upewnij się że klucz pochodzi z aistudio.google.com i projekt ma włączone Gemini API')
    }
    if ((status === 429 || status === 503) && attempt < 3) {
      await new Promise(r => setTimeout(r, 1500 * 2 ** attempt))
      return callGemini(items, apiKey, signal, attempt + 1)
    }
    throw new Error(msg)
  }
  const data = await res.json()

  if (data.candidates?.[0]?.finishReason === 'SAFETY') {
    throw new Error('Odpowiedź zablokowana przez filtr bezpieczeństwa Google')
  }

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || ''
  const result = extractJsonArray(text)

  if (result) return result

  if (attempt < 2) {
    await new Promise(r => setTimeout(r, 1200 * (attempt + 1)))
    return callGemini(items, apiKey, signal, attempt + 1)
  }

  throw new Error(`Nieoczekiwana odpowiedź modelu: ${text.slice(0, 120)}`)
}

export async function aiCategorizeTransactions(transactions, apiKey, merchantCache = {}) {
  if (!apiKey?.trim() || !transactions.length) return { cats: {}, newCats: [], cacheUpdates: {} }

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 90_000)

  try {
    return await _runCategorization(transactions, apiKey, controller.signal, merchantCache)
  } catch (e) {
    if (e?.name === 'AbortError') throw new Error('Przekroczono limit czasu kategoryzacji AI (90s)')
    throw e
  } finally {
    clearTimeout(timeoutId)
  }
}

async function _runCategorization(transactions, apiKey, signal, merchantCache = {}) {
  const toProcess = transactions
    .map((tx, i) => ({ i, tx }))
    .filter(({ tx }) => tx.category === 'other' && tx.isExpense && !tx.isInternal)

  if (!toProcess.length) return { cats: {}, newCats: [], cacheUpdates: {}, __none: true }

  const cats = {}
  const newCatsMap = {}
  const cacheUpdates = {}
  let iconIdx = 0
  let colorIdx = 0

  // Pre-apply merchant cache — skip AI for known merchants
  const remaining = []
  for (const entry of toProcess) {
    const key = (entry.tx.description || '').toLowerCase().trim()
    if (merchantCache[key]) {
      cats[entry.i] = merchantCache[key]
    } else {
      remaining.push({ ...entry, key })
    }
  }

  if (!remaining.length) return { cats, newCats: [], cacheUpdates, __none: true }

  // Deduplicate: group by normalized description, send only unique ones to AI
  const descMap = {}
  for (const entry of remaining) {
    if (!descMap[entry.key]) descMap[entry.key] = { tx: entry.tx, indices: [] }
    descMap[entry.key].indices.push(entry.i)
  }
  const unique = Object.entries(descMap)

  const CHUNK = 25
  const CONCURRENCY = 3

  // Rozgrzej cache modelu przed równoległymi requestami
  await discoverModel(apiKey, signal)

  // Podziel na chunki
  const chunks = []
  for (let offset = 0; offset < unique.length; offset += CHUNK) {
    chunks.push(unique.slice(offset, offset + CHUNK))
  }

  // Przetwarzaj CONCURRENCY chunków równolegle
  for (let i = 0; i < chunks.length; i += CONCURRENCY) {
    const batch = chunks.slice(i, i + CONCURRENCY)
    const batchResults = await Promise.all(
      batch.map(chunk => {
        const items = chunk.map(([, { tx }], ci) => ({ id: ci, d: tx.description }))
        return callGemini(items, apiKey, signal)
      })
    )
    batchResults.forEach((parsed, batchIdx) => {
      const chunk = batch[batchIdx]
      parsed.forEach(r => {
        if (r.id < 0 || r.id >= chunk.length) return
        const [key, { indices }] = chunk[r.id]
        const raw = (r.cat || r.category || r.kategoria || '').trim()
        const standard = resolveStandardCat(raw)

        let catId
        if (standard) {
          catId = standard
        } else if (raw) {
          const slug = slugify(raw)
          if (!newCatsMap[slug]) {
            newCatsMap[slug] = {
              id: slug,
              label: raw.charAt(0).toUpperCase() + raw.slice(1),
              icon: AI_CAT_ICONS[iconIdx++ % AI_CAT_ICONS.length],
              color: AI_CAT_COLORS[colorIdx++ % AI_CAT_COLORS.length],
            }
          }
          catId = slug
        } else {
          catId = 'other'
        }

        for (const txIdx of indices) cats[txIdx] = catId
        cacheUpdates[key] = catId
      })
    })
  }

  return { cats, newCats: Object.values(newCatsMap), cacheUpdates }
}
