import { median } from './analysis.js'

// Benchmark: max recommended % of salary per category
const BENCHMARKS = {
  food:          0.15,
  restaurants:   0.08,
  shopping:      0.10,
  subscriptions: 0.04,
  entertainment: 0.05,
  transport:     0.08,
  health:        0.05,
  utilities:     0.30,
  fitness:       0.03,
  education:     0.03,
  other:         0.10,
  // travel omitted — too lumpy for monthly benchmarking
}

// Realistic reduction % per category
const REDUCTION = {
  restaurants:   0.30,
  entertainment: 0.30,
  shopping:      0.20,
  subscriptions: 0.25,
  food:          0.10,
  transport:     0.15,
  fitness:       0.10,
  health:        0.10,
  utilities:     0.08,
  education:     0.10,
  other:         0.15,
}

const TIPS = {
  restaurants:   [
    'Gotuj w domu przynajmniej 4× w tygodniu',
    'Ogranicz zamówienia z Wolta/Pyszne do 1–2 razy w tygodniu',
    'Zabieraj lunch do pracy zamiast jadać na mieście',
  ],
  shopping:      [
    'Stosuj zasadę 48h — poczekaj 2 dni przed każdym zakupem',
    'Porównuj ceny na Ceneo przed większymi zakupami',
    'Kupuj ubrania w końcówkach sezonów (rabaty do –70%)',
  ],
  subscriptions: [
    'Przejrzyj wszystkie subskrypcje i anuluj nieużywane',
    'Dziel konta rodzinne (Spotify, Netflix) gdzie możliwe',
    'Sprawdź duplikaty — np. 2 platformy streamingowe naraz',
  ],
  entertainment: [
    'Korzystaj z darmowych alternatyw — YouTube, Twitch, podcasti',
    'Kupuj bilety z wyprzedzeniem — nawet 2× taniej',
  ],
  food:          [
    'Rób listę zakupów i trzymaj się jej',
    'Śledź gazetki Biedronka/Lidl — najlepsze promocje na dany tydzień',
    'Planuj posiłki na tydzień, aby zmniejszyć marnotrawstwo',
  ],
  transport:     [
    'Komunikacja miejska lub rower na trasy do 5 km',
    'Carpooling do pracy lub na regularne trasy',
    'Aplikacje porównujące ceny paliwa (np. Yanosik)',
  ],
  fitness:       [
    'Sprawdź czy pracodawca dofinansowuje fitness przez kafeterię',
    'Darmowe treningi na YouTube (Athlean-X, MommaStrong itp.)',
  ],
  health:        [
    'Korzystaj z NFZ tam, gdzie czas oczekiwania jest akceptowalny',
    'Kupuj leki generyczne — identyczny skład, niższa cena',
  ],
  utilities:     [
    'Negocjuj czynsz przy każdym przedłużeniu umowy',
    'Porównaj oferty dostawców prądu/gazu na platformie URE',
  ],
  other:         [
    'Przejrzyj nieregularne wydatki i oceń co można ograniczyć',
  ],
}

// Kategorie, w których podpowiadamy cięcia mimo wydatków w normie.
// Zdrowia, rachunków i edukacji celowo tu nie ma.
const FLEXIBLE = new Set(['restaurants', 'entertainment', 'shopping', 'subscriptions', 'food', 'transport'])

/**
 * past: pełne okresy rozliczeniowe z analysis.js (najwyżej 6 ostatnich)
 * recurringExtra: stałe płatności, których nie ma wśród wydatków
 * Returns null when not enough data.
 */
export function generateSavingsAdvice({ past = [], salary, goals = [], recurringExtra = 0 }) {
  const monthCount = past.length
  if (!monthCount || salary <= 0) return null

  // Suma kategorii w każdym okresie, także zero: jednorazowy zakup to nie stały koszt
  const catByMonth = {}
  for (const cat of new Set(past.flatMap((p) => p.items.map((e) => e.category)))) {
    catByMonth[cat] = past.map((p) =>
      p.items.filter((e) => e.category === cat).reduce((s, e) => s + e.amount, 0))
  }

  // Build category stats
  const catStats = {}
  Object.entries(catByMonth).forEach(([catId, amounts]) => {
    const med = median(amounts)
    const benchmark = BENCHMARKS[catId]
    const benchmarkAmt = benchmark != null ? salary * benchmark : null
    const overBenchmark = benchmarkAmt != null && med > benchmarkAmt
    catStats[catId] = {
      catId,
      median: med,
      monthCount: amounts.length,
      benchmark,
      benchmarkAmt,
      overBenchmark,
      excessAmt: benchmarkAmt != null ? Math.max(0, med - benchmarkAmt) : 0,
      pctOfSalary: med / salary,
    }
  })

  // Generate recommendations
  const recommendations = []
  Object.values(catStats).forEach(stat => {
    if (stat.benchmarkAmt == null) return // no benchmark (travel)
    if (stat.median < salary * 0.005) return // drobiazg
    if (!stat.overBenchmark && !FLEXIBLE.has(stat.catId)) return

    const reductionPct = REDUCTION[stat.catId] || 0.15
    let savingsMonthly, reason

    if (stat.overBenchmark) {
      savingsMonthly = stat.excessAmt
      reason = 'over_benchmark'
    } else {
      savingsMonthly = stat.median * reductionPct
      reason = 'opportunity'
    }

    if (savingsMonthly < salary * 0.003) return

    recommendations.push({
      catId:         stat.catId,
      median:        stat.median,
      benchmarkAmt:  stat.benchmarkAmt,
      pctOfSalary:   stat.pctOfSalary,
      overBenchmark: stat.overBenchmark,
      reductionPct,
      savingsMonthly: Math.round(savingsMonthly),
      savingsAnnual:  Math.round(savingsMonthly * 12),
      reason,
      tips: TIPS[stat.catId] || [],
    })
  })

  // Sort: over-benchmark first, then by savings amount
  recommendations.sort((a, b) => {
    if (a.overBenchmark !== b.overBenchmark) return a.overBenchmark ? -1 : 1
    return b.savingsMonthly - a.savingsMonthly
  })

  const totalPotentialMonthly = recommendations.reduce((s, r) => s + r.savingsMonthly, 0)

  // Average monthly spend across complete months
  const avgMonthlySpend = past.reduce((s, p) =>
    s + p.items.reduce((ps, e) => ps + e.amount, 0), 0) / monthCount

  const currentMonthlySavings = salary - avgMonthlySpend - recurringExtra
  const optimizedMonthlySavings = currentMonthlySavings + totalPotentialMonthly

  // Goal simulations
  const goalSims = goals
    .filter(g => g.targetAmount > g.currentAmount)
    .map(g => {
      const remaining = g.targetAmount - g.currentAmount
      const monthsNow = currentMonthlySavings > 0 ? Math.ceil(remaining / currentMonthlySavings) : null
      const monthsOpt = optimizedMonthlySavings > 0 ? Math.ceil(remaining / optimizedMonthlySavings) : null
      return {
        id: g.id,
        name: g.name,
        remaining,
        monthsNow,
        monthsOpt,
        monthsSaved: (monthsNow != null && monthsOpt != null) ? monthsNow - monthsOpt : null,
      }
    })
    .filter(g => g.monthsOpt != null && g.monthsSaved !== 0)
    .slice(0, 3)

  return {
    monthCount,
    avgMonthlySpend,
    currentMonthlySavings,
    optimizedMonthlySavings,
    recommendations: recommendations.slice(0, 6),
    totalPotentialMonthly,
    totalPotentialAnnual: totalPotentialMonthly * 12,
    goalSims,
  }
}
