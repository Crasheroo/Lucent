// Rozpoznawanie sklepów: słowa kluczowe i pamięć kategorii. Wszystko działa na urządzeniu.

const PL = { ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z' }

// Małe litery bez polskich znaków, same słowa rozdzielone pojedynczą spacją
export function normalizeText(text) {
  return (text || '').toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (c) => PL[c])
    .replace(/[^a-z0-9&+.]+/g, ' ')
    .trim()
}

// Zasady dopasowania (po normalizacji):
//   'slowo'   początek słowa („orlen” pasuje do „orlen24”)
//   'slowo '  całe słowo („dia ” nie pasuje do „media”)
//   słowa od 7 liter pasują też w środku („superapteki”)
// Kolejność kategorii ma znaczenie: „uber eats” musi być sprawdzone przed „uber”.
const KEYWORDS = {
  restaurants: [
    'uber eats', 'bolt food', 'mcdonald', 'kfc ', 'burger king', 'max premium burgers', 'subway', 'pizza', 'pizzeria',
    'restauracja', 'bar mleczny', 'kebab', 'sushi', 'dominos', 'domino s', 'kawiarnia', 'cafe', 'coffee', 'caffe',
    'starbucks', 'costa coffee', 'green caffe nero', 'pyszne', 'deliveroo', 'just eat', 'wolt', 'glovo', 'restaurant',
    'bistro', 'mleczarnia', 'fastfood', 'fast food', 'lunchbar', 'jadlodajnia', 'stolowka', 'bar szybkiej', 'pasibus',
    'popeyes', 'pizza hut', 'da grasso', 'telepizza', 'north fish', 'salad story', 'bobby burger', 'zahir kebab',
    'lodziarnia', 'lody ', 'grycan', 'ramen', 'burger', 'pierogarnia', 'nalesnikarnia', 'sphinx', 'olimp ',
  ],
  subscriptions: [
    'netflix', 'spotify', 'hbo ', 'hbomax', 'max.com', 'disney', 'apple.com', 'apple music', 'google play', 'google one',
    'youtube', 'tidal', 'deezer', 'microsoft', 'adobe', 'canva', 'chatgpt', 'openai', 'anthropic', 'claude.ai',
    'notion', 'dropbox', 'icloud', 'lastpass', 'nordvpn', 'protonmail', 'proton', 'setapp', '1password', 'github',
    'amazon prime', 'prime video', 'skyshowtime', 'player.pl', 'audioteka', 'storytel', 'legimi', 'bookbeat', 'empik go',
    'allegro smart', 'patreon', 'cda premium', 'canal+ online', 'viaplay', 'crunchyroll',
  ],
  food: [
    'biedronka', 'jmp s.a', 'jeronimo martins', 'lidl', 'kaufland', 'zabka', 'auchan', 'carrefour', 'tesco', 'netto ',
    'stokrotka', 'spar ', 'eurospar', 'delikatesy', 'intermarche', 'spozywcz', 'lewiatan', 'polomarket', 'polo market',
    'freshmarket', 'aldi ', 'dino ', 'dino polska', 'topaz ', 'groszek', 'abc sklep', 'odido', 'chata polska',
    'gama ', 'selgros', 'makro ', 'eurocash', 'twoj market', 'arhelan', 'sklep abc', 'frisco', 'barbora', 'lisek.app',
    'warzywniak', 'warzywa', 'owoce', 'piekarnia', 'putka', 'goraco polecam', 'masarnia',
    'cukiernia', 'mieso ', 'wedliny', 'rybny', 'sklep spoz', 'supermarket', 'minimarket', 'market spoz', 'carrefour express',
    'duzy ben', 'al.capone', 'alkohole', 'monopolowy', 'swieze', 'bio planet', 'organic market', 'karmello', 'krakowski kredens',
    'rewe ', 'edeka', 'albert heijn', 'coop ', 'migros', 'denner', 'penny ', 'hofer', 'billa', 'mercadona', 'dia ', 'leclerc',
  ],
  health: [
    'apteka', 'apteki', 'superapteki', 'pharmacy', 'apotheke', 'rossmann', 'hebe ', 'drogeria', 'leki ', 'dr max', 'doz.pl', 'ziko',
    'medicover', 'luxmed', 'lux med', 'enel med', 'polmed', 'diagnostyka', 'alab ', 'alab laboratoria', 'synevo', 'szpital',
    'przychodnia', 'hospital', 'klinika', 'poradnia', 'dentysta', 'stomatolog', 'dentist', 'ortodon', 'fizjoterap', 'rehabilit',
    'optyk', 'optical', 'vision express', 'okulist', 'psycholog', 'znany lekarz', 'znanylekarz', 'lekarz', 'dermatolog',
    'dm drogerie', 'boots ', 'barber', 'fryzjer', 'kosmetycz', 'sephora', 'douglas', 'super pharm', 'superpharm',
    'gemini', 'drogerie natura', 'cosmedica', 'booksy', 'notino',
  ],
  fitness: [
    'silownia', 'gym ', 'gymbeam', 'fitness', 'zdrofit', 'calypso', 'multisport', 'cityfit', 'just gym', 'mcfit',
    'basic fit', 'holmes place', 'xtreme', 'fit fabric', 'well fitness', 'basen', 'aquapark', 'fabryka formy',
    'crossfit', 'joga', 'yoga', 'sfd ', 'trec nutrition', 'wk dzik', 'kort ', 'scianka', 'my benefit',
  ],
  travel: [
    'hotel', 'booking', 'airbnb', 'lotnisko', 'airport', 'marriott', 'hilton', 'ibis ', 'novotel', 'accor', 'hostel',
    'wizzair', 'wizz air', 'ryanair', 'easyjet', 'pll lot', 'lot.com', 'lufthansa', 'klm ', 'itaka', 'rainbow tours', 'tui ',
    'coral travel', 'esky', 'noclegi', 'pensjonat', 'agroturystyka', 'schronisko', 'trivago', 'kiwi.com', 'duty free',
    'slowhop', 'travelist', 'wakacje.pl', 'camping',
  ],
  transport: [
    'uber', 'bolt', 'freenow', 'free now', 'itaxi', 'taxi', 'taksowk', 'pkp', 'koleo', 'polregio', 'koleje', 'intercity', 'ztm ',
    'mzk ', 'mpk ', 'mpk lodz', 'migawka', 'skm ', 'wkd ', 'jakdojade', 'mobilet', 'moovit', 'paliwo', 'orlen', 'shell',
    'circle k', 'lotos', 'bp ', 'moya', 'amic ', 'mol ', 'avia ', 'stacja paliw', 'parking', 'apcoa', 'skycash', 'autopay mobility',
    'mpay', 'anpr', 'autostrada', 'e toll', 'etoll', 'a2 ', 'a4 ', 'flixbus', 'polskibus', 'blablacar', 'traficar', 'panek carsharing', 'mevo',
    'veturilo', 'nextbike', 'lime ', 'tier ', 'dott ', 'myjnia', 'wulkanizac', 'warsztat', 'mechanik', 'stacja kontroli', 'norauto',
    'inter cars', 'intercars', 'oponeo', 'iparts', 'db bahn', 'deutsche bahn', 'renfe', 'sncf', 'trenitalia', 'obb ', 'greenway', 'ekoen',
  ],
  entertainment: [
    'cinema', 'multikino', 'helios', 'kino ', 'steam', 'epic games', 'playstation', 'xbox', 'nintendo', 'bilety', 'ebilet',
    'ticketmaster', 'biletomat', 'going.', 'eventim', 'teatr', 'filharmonia', 'opera ', 'muzeum', 'escape room', 'totalcasino',
    'lotto', 'totalizator', 'sts ', 'fortuna zaklady', 'superbet', 'betclic', 'casino', 'hellcase', 'csgo', 'skinport',
    'skinbaron', 'buff.163', 'waxpeer', 'eneba', 'g2a', 'kinguin', 'instant gaming', 'gamivo', 'fanatical', 'humble bundle',
    'gog.com', 'twitch', 'kick.com', 'roblox', 'riot games', 'blizzard', 'zoo ', 'kregle', 'kregielnia', 'bilard', 'park rozrywki',
    'energylandia', 'gokart', 'klub ', 'pub ', 'koncert', 'festiwal',
  ],
  utilities: [
    'tauron', 'pge ', 'enea ', 'energa', 'innogy', 'e.on', 'eon ', 'czynsz', 'woda ', 'wodociag', 'zwik', 'mpwik', 'aquanet', 'gaz ',
    'gazownia', 'pgnig', 'veolia', 'fortum', 'cieplownia', 'spoldzielnia', 'wspolnota mieszk', 'administracja budynk',
    'orange', 'play online', 'play ', 'p4 sp', 't mobile', 'plus gsm', 'polkomtel', 'nju mobile', 'virgin mobile', 'heyah',
    'mobile vikings', 'lycamobile', 'netia', 'inea', 'vectra', 'upc ', 'toya ', 'multimedia polska', 'polsat box', 'cyfrowy polsat', 'canal+',
    'nc+', 'rtv abonament', 'zus ', 'urzad skarbowy', 'urzad miasta', 'podatek', 'pzu', 'warta ', 'ergo hestia', 'allianz', 'link4',
    'generali', 'uniqa', 'compensa', 'proama', 'ubezpiecz', 'ogrzewanie', 'smieci', 'edf ', 'engie', 'vattenfall',
  ],
  education: [
    'uczelnia', 'uniwersytet', 'politechnika', 'szkola', 'szkolenie', 'przedszkole', 'zlobek', 'udemy', 'coursera',
    'linkedin learning', 'skillshare', 'duolingo', 'masterclass', 'edx ', 'kurs ', 'korepetycje', 'helion', 'osrodek szkolenia',
    'nauka jazdy', 'word lodz', 'preply', 'tutlo', 'etutor', 'swiat ksiazki', 'ksiegarnia', 'taniaksiazka', 'bonito',
  ],
  shopping: [
    'allegro', 'amazon', 'zalando', 'empik', 'media markt', 'mediamarkt', 'media expert', 'rtv euro agd', 'euro rtv', 'euro net',
    'neonet', 'x kom', 'xkom', 'morele', 'komputronik', 'al.to', 'ikea', 'leroy merlin', 'castorama', 'obi ', 'bricomarche',
    'bricoman', 'psb mrowka', 'mrowka', 'jysk', 'agata meble', 'black red white', 'brw ', 'homla', 'pepco', 'action ', 'dealz', 'tedi ',
    'kik ', 'flying tiger', 'h&m', 'h m ', 'zara ', 'reserved', 'mohito', 'sinsay', 'cropp', 'house ', 'ccc ', 'eobuwie', 'modivo',
    'deichmann', 'halfprice', 'half price', 'tk maxx', 'tkmaxx', 'new yorker', 'primark', 'c&a', 'medicine ', 'bershka', 'stradivarius',
    'pull&bear', 'pull bear', 'smyk', 'decathlon', 'martes sport', 'intersport', 'go sport', 'nike ', 'adidas', '4f ', 'aliexpress',
    'temu', 'shein', 'ebay', 'asos', 'aboutyou', 'about you', 'vinted', 'erli', 'olx', 'otto ', 'fnac', 'apart ', 'yes bizuteria',
    'pandora', 'kwiaciarnia', 'poczta polska', 'inpost', 'botland', 'zooplus', 'krakvet', 'zoologicz', 'maxi zoo', 'kakadu',
    'weterynar', 'lecznica dla zwierzat', 'josera', 'aquael', 'x lab', 'bambu lab',
  ],
}

const RULES = Object.entries(KEYWORDS).map(([category, words]) => [
  category,
  words.map((word) => {
    const w = normalizeText(word)
    if (word.endsWith(' ')) return ` ${w} `
    return w.length >= 7 ? w : ` ${w}`
  }),
])

export function guessCategory(text) {
  const haystack = ` ${normalizeText(text)} `
  for (const [category, needles] of RULES) {
    if (needles.some((needle) => haystack.includes(needle))) return category
  }
  return 'other'
}

// ── Pamięć kategorii ──────────────────────────────────────────

const NOISE = new Set(['sp', 'zoo', 'z', 'o', 'oo', 'o.o', 'sa', 's.a', 's.a.', 'spolka', 'sklep', 'nr', 'ul', 'pl', 'pol', 'polska', 'www', 'platnosc', 'karta', 'blik', 'zakup'])

// „ŻABKA Z1234 K.1 ŁÓDŹ” i „Żabka Z987 Łódź” to ten sam sklep
export function merchantKey(description) {
  const words = normalizeText(description).split(' ')
    .map((w) => w.replace(/^[.+&]+|[.+&]+$/g, ''))
    .filter((w) => w.length > 1 && !/\d/.test(w) && !NOISE.has(w))
  return words.join(' ') || normalizeText(description)
}

// Buduje pamięć z historii wydatków. Historia i tak się synchronizuje,
// więc nauczone kategorie przechodzą między urządzeniami.
//   chosen:  kategoria wybrana ręcznie, wygrywa ze wszystkim
//   usual:   najczęstsza kategoria, używana tylko gdy nic innego nie pasuje
export function buildMemory(expenses = [], validCategories = null, legacyCache = {}) {
  const chosen = new Map()
  const votes = new Map()
  const valid = (c) => c && c !== 'other' && (!validCategories || validCategories.has(c))

  for (const e of expenses) {
    const key = merchantKey(e.description)
    if (!key) continue
    if (e.categoryChosenAt) {
      const prev = chosen.get(key)
      if ((!prev || prev.at < e.categoryChosenAt) && (!validCategories || validCategories.has(e.category))) {
        chosen.set(key, { at: e.categoryChosenAt, category: e.category })
      }
    }
    if (!valid(e.category)) continue
    const counts = votes.get(key) || {}
    counts[e.category] = (counts[e.category] || 0) + 1
    votes.set(key, counts)
  }

  const usual = new Map()
  for (const [text, category] of Object.entries(legacyCache || {})) {
    if (valid(category)) usual.set(merchantKey(text), category)
  }
  for (const [key, counts] of votes) {
    usual.set(key, Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0])
  }
  return { chosen, usual }
}

// Podpowiedź dla wpisanego lub zeskanowanego opisu; null, gdy nic nie pasuje
export function suggestCategory(description, memory) {
  const key = merchantKey(description)
  if (!key) return null
  const chosen = memory?.chosen.get(key)
  if (chosen) return chosen.category
  const guess = guessCategory(description)
  if (guess !== 'other') return guess
  return memory?.usual.get(key) || null
}

// Nakłada pamięć na transakcje z importu. Zwraca nową listę i liczbę zmienionych.
export function applyMemory(transactions, memory) {
  let remembered = 0
  const result = transactions.map((tx) => {
    if (!tx.isExpense || tx.isInternal) return tx
    const key = merchantKey(tx.description)
    const category = memory.chosen.get(key)?.category
      || ((tx.category === 'other' || tx.weakCategory) ? memory.usual.get(key) : null)
    if (!category || category === tx.category) return tx
    remembered++
    return { ...tx, category, weakCategory: false }
  })
  return { transactions: result, remembered }
}

// Inne wydatki z tego samego sklepu w innej kategorii (do zmiany jednym dotknięciem)
export function sameMerchant(expenses, expense, category) {
  const key = merchantKey(expense.description)
  return expenses.filter((e) => e.id !== expense.id && e.category !== category && merchantKey(e.description) === key)
}
