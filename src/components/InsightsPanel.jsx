import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Share } from '@capacitor/share'
import { buildAiSummary } from '../services/analysis.js'
import { isNative } from '../services/notifications.js'
import { formatDate } from '../utils/constants.js'
import styles from './InsightsPanel.module.css'

function plural(n, one, few, many) {
  if (n === 1) return one
  const d = n % 10, h = n % 100
  return d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many
}

function Forecast({ forecast, salary, format, onImport }) {
  if (forecast.status === 'no-data') return null
  if (forecast.status !== 'ok') {
    return (
      <div className={styles.forecast}>
        <p className={styles.label}>Prognoza na koniec miesiąca</p>
        <p className={styles.note}>
          {forecast.status === 'stale'
            ? `Ostatni wydatek jest sprzed ${forecast.idle} dni. Dodaj nowsze, żeby prognoza miała sens.`
            : 'Pojawi się po dwóch pełnych miesiącach zapisywania wydatków. Możesz też wczytać wyciąg z banku.'}
        </p>
        <button className={styles.link} onClick={onImport}>Importuj z banku</button>
      </div>
    )
  }

  const { spent, expected, low, high, left, daysLeft } = forecast
  const max = Math.max(salary, high, 1)
  const over = salary > 0 && expected > salary
  const color = over ? '#ff453a' : salary > 0 && expected > salary * 0.9 ? '#ff9f0a' : '#30d158'
  return (
    <div className={styles.forecast}>
      <p className={styles.label}>Prognoza na koniec miesiąca</p>
      <p className={styles.big}>{format(expected)}</p>
      <p className={styles.note}>
        {high - low > expected * 0.02 ? `Zwykle między ${format(low)} a ${format(high)}. ` : ''}
        {daysLeft > 0 ? `Zostało ${daysLeft} ${plural(daysLeft, 'dzień', 'dni', 'dni')}.` : 'To ostatni dzień okresu.'}
      </p>
      <div className={styles.bar} role="img" aria-label={`Wydano ${format(spent)}, prognoza ${format(expected)}`}>
        <div className={styles.barExpected} style={{ width: `${(expected / max) * 100}%`, background: color }} />
        <div className={styles.barSpent} style={{ width: `${(spent / max) * 100}%`, background: color }} />
      </div>
      <div className={styles.barLegend}>
        <span>Wydane: {format(spent)}</span>
        {left != null && (
          <span style={{ color }}>{over ? `Zabraknie ${format(-left)}` : `Zostanie ok. ${format(left)}`}</span>
        )}
      </div>
    </div>
  )
}

// Od najważniejszych: co kosztuje, co jest błędem, co się zmieniło
function buildCards({ analysis, name, format }) {
  const cards = []
  for (const e of analysis.doubles) {
    cards.push({ tone: 'warn', icon: '⚠️', title: `Podwójna płatność? ${e.description}`, text: `Dwa razy ${format(e.amount)} tego samego dnia (${formatDate(e.date)}). Sprawdź, czy to nie pomyłka.` })
  }
  for (const r of analysis.raised) {
    const diff = r.amount - r.raisedFrom
    cards.push({ tone: 'warn', icon: '📈', title: `Podwyżka: ${r.name}`, text: `Z ${format(r.raisedFrom)} na ${format(r.amount)}${r.every === 'monthly' ? `, czyli ${format(diff * 12)} więcej rocznie` : ''}.` })
  }
  for (const b of analysis.budgetRisks) {
    cards.push({
      tone: 'warn', icon: '🎯', title: `${b.over ? 'Limit przekroczony' : 'Limit zagrożony'}: ${name(b.category)}`,
      text: b.over
        ? `Wydane ${format(b.spent)} z ${format(b.limit)}.`
        : `Wydane ${format(b.spent)} z ${format(b.limit)}. W tym tempie wyjdzie ok. ${format(b.expected)}.`,
    })
  }
  for (const e of analysis.unusual) {
    cards.push({ tone: 'info', icon: '🔎', title: `Większy wydatek niż zwykle: ${e.description}`, text: `${format(e.amount)}, a zwykle ${e.basis === 'shop' ? 'w tym miejscu' : `w kategorii ${name(e.category)}`} ok. ${format(e.usual)}.` })
  }
  for (const c of analysis.changes) {
    const more = c.diff > 0
    cards.push({
      tone: more ? 'info' : 'good', icon: more ? '↗️' : '👏',
      title: `${name(c.category)}: ${more ? 'więcej' : 'mniej'} niż zwykle o ${format(Math.abs(c.diff))}`,
      text: `Do tego dnia miesiąca wydane ${format(c.spent)}, zwykle ${format(c.usual)}.`,
    })
  }
  return cards
}

export default function InsightsPanel({ analysis, salary, goals, budgets, categoryName, format }) {
  const navigate = useNavigate()
  const [allCards, setAllCards] = useState(false)
  const [allRepeating, setAllRepeating] = useState(false)
  const [preview, setPreview] = useState(false)
  const [copied, setCopied] = useState('')

  const cards = useMemo(() => buildCards({ analysis, name: categoryName, format }), [analysis, categoryName, format])
  const summary = useMemo(
    () => buildAiSummary({ analysis, salary, goals, budgets, categoryName, format }),
    [analysis, salary, goals, budgets, categoryName, format]
  )
  const { repeating, repeatingYearly } = analysis
  const visibleCards = allCards ? cards : cards.slice(0, 4)
  const visibleRepeating = allRepeating ? repeating : repeating.slice(0, 5)

  const sendSummary = async () => {
    setCopied('')
    try {
      if (isNative()) await Share.share({ text: summary })
      else {
        await navigator.clipboard.writeText(summary)
        setCopied('Skopiowane. Wklej w ChatGPT, Claude albo Gemini.')
      }
    } catch (e) {
      if (/cancel|abort/i.test(`${e?.name} ${e?.message}`)) return
      setPreview(true)
      setCopied('Nie udało się automatycznie. Zaznacz i skopiuj tekst poniżej.')
    }
  }

  const hasData = analysis.periods.current.items.length > 0 || analysis.periods.past.length > 0
  if (!hasData) return null

  return (
    <>
      <Forecast forecast={analysis.forecast} salary={salary} format={format} onImport={() => navigate('/import')} />

      {cards.length > 0 && (
        <section>
          <h2 className={styles.heading}>Warto zauważyć</h2>
          {visibleCards.map((c, i) => (
            <div key={i} className={`${styles.card} ${styles[c.tone] || ''}`}>
              <span className={styles.icon} aria-hidden="true">{c.icon}</span>
              <span className={styles.cardBody}>
                <span className={styles.cardTitle}>{c.title}</span>
                <span className={styles.cardText}>{c.text}</span>
              </span>
            </div>
          ))}
          {cards.length > 4 && (
            <button className={styles.link} onClick={() => setAllCards((v) => !v)}>
              {allCards ? 'Pokaż mniej' : `Pokaż jeszcze ${cards.length - 4}`}
            </button>
          )}
        </section>
      )}

      {repeating.length > 0 && (
        <section>
          <h2 className={styles.heading}>Powtarzalne płatności</h2>
          <div className={styles.group}>
            <div className={styles.groupTotal}>
              <span>{repeating.length} {plural(repeating.length, 'płatność', 'płatności', 'płatności')}</span>
              <strong>{format(repeatingYearly)} rocznie</strong>
            </div>
            {visibleRepeating.map((r) => (
              <div key={r.ids[0]} className={styles.row}>
                <span className={styles.rowName}>
                  {r.name}
                  <span className={styles.rowSub}>{r.every === 'monthly' ? 'co miesiąc' : 'co rok'}, ostatnio {formatDate(r.lastDate)}</span>
                </span>
                <span className={styles.rowAmount}>
                  {format(r.amount)}
                  {r.every === 'monthly' && <span className={styles.rowSub}>{format(r.yearly)}/rok</span>}
                </span>
              </div>
            ))}
          </div>
          {repeating.length > 5 && (
            <button className={styles.link} onClick={() => setAllRepeating((v) => !v)}>
              {allRepeating ? 'Pokaż mniej' : `Pokaż jeszcze ${repeating.length - 5}`}
            </button>
          )}
        </section>
      )}

      <section className={styles.ai}>
        <h2 className={styles.aiTitle}>Zapytaj swoje AI</h2>
        <p className={styles.note}>
          Gotowe pytanie z podsumowaniem Twojego budżetu. Zawiera tylko sumy: bez imienia, nazw sklepów i pojedynczych wydatków. Lucent niczego nie wysyła sam.
        </p>
        <button className={styles.primary} onClick={sendSummary}>{isNative() ? 'Udostępnij podsumowanie' : 'Kopiuj podsumowanie'}</button>
        <button className={styles.link} onClick={() => setPreview((v) => !v)}>{preview ? 'Ukryj podgląd' : 'Zobacz, co zawiera'}</button>
        {copied && <p className={styles.note} role="status">{copied}</p>}
        {preview && <pre className={styles.preview}>{summary}</pre>}
      </section>
    </>
  )
}
