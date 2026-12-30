import React, { useState, useRef, useMemo, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import useStore from '../store/useStore.js'
import { CATEGORIES, formatDate } from '../utils/constants.js'
import { useFormatCurrency } from '../hooks/useFormatCurrency.js'
import { useTranslation } from '../hooks/useTranslation.js'
import { localDateStr } from '../utils/dates.js'
import { isNative } from '../services/notifications.js'
import { buildMemory, applyMemory } from '../services/merchants.js'
import { parseBank, readFileAsText } from '../services/bankParser.js'
import { redactNumbers } from '../services/redact.js'
import { aiCategorizeTransactions, namesForAi } from '../services/aiCategorizer.js'
import styles from './Import.module.css'

export default function Import() {
  const navigate = useNavigate()
  const t = useTranslation()
  const { addExpense, customCategories, addCustomCategory, expenses, settings, merchantCache, updateMerchantCache } = useStore()
  const formatAmount = useFormatCurrency()
  const allCategories = [...CATEGORIES, ...(customCategories || [])]
  const fileRef = useRef(null)

  const [step, setStep] = useState('upload') // upload | summary | preview | success
  const [parsing, setParsing] = useState(false)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiStatus, setAiStatus] = useState('') // '' | 'ok:N' | 'error:msg' | 'nokey'
  const [showAiList, setShowAiList] = useState(false)
  const [error, setError] = useState('')
  const [transactions, setTransactions] = useState([])
  const [selected, setSelected] = useState({})
  const [cats, setCats] = useState({})
  const [filterMode, setFilterMode] = useState('expenses')
  const [importedCount, setImportedCount] = useState(0)
  const [skippedCount, setSkippedCount] = useState(0)
  const [importedRange, setImportedRange] = useState(null)
  const [remembered, setRemembered] = useState(0)
  const autoCatsRef = useRef({}) // kategorie nadane automatycznie, do odróżnienia wyborów ręcznych
  const mountedRef = useRef(true)
  useEffect(() => () => { mountedRef.current = false }, [])

  const runAi = async (parsed, apiKey) => {
    setAiLoading(true)
    setAiStatus(`loading:${namesForAi(parsed, merchantCache).length}`)
    try {
      const { cats: aiCats, newCats, __none } = await aiCategorizeTransactions(parsed, apiKey, merchantCache)
      if (!mountedRef.current) return
      if (__none) {
        setAiStatus('none')
      } else {
        const existingIds = new Set((customCategories || []).map(c => c.id))
        for (const cat of newCats) {
          if (!existingIds.has(cat.id)) addCustomCategory(cat)
        }
        const count = Object.keys(aiCats).length
        if (count > 0) {
          autoCatsRef.current = { ...autoCatsRef.current, ...aiCats }
          setCats(prev => ({ ...prev, ...aiCats }))
        }
        setAiStatus(`ok:${count}`)
      }
    } catch (e) {
      if (!mountedRef.current) return
      setAiStatus(`error:${e?.message || 'Błąd API'}`)
    }
    setAiLoading(false)
  }

  const handleFile = async (file) => {
    if (!file) return
    setParsing(true)
    setError('')
    setAiStatus('')
    try {
      const text = await readFileAsText(file)
      const raw = parseBank(text)
      if (!raw || raw.length === 0) {
        setError(t.import.errorParse)
        setParsing(false)
        return
      }
      // Kategorie zapamiętane z wcześniejszych wydatków: na urządzeniu i bez AI
      const memory = buildMemory(expenses, new Set(allCategories.map((c) => c.id)), merchantCache)
      const { transactions: parsed, remembered: count } = applyMemory(raw, memory)
      setRemembered(count)

      const sel = {}, catMap = {}
      parsed.forEach((tx, i) => {
        sel[i] = tx.isExpense && !tx.isInternal
        catMap[i] = tx.category
      })
      setTransactions(parsed)
      setSelected(sel)
      setCats(catMap)
      autoCatsRef.current = catMap
      setStep('summary')
      setParsing(false)

      setAiStatus('nokey') // AI rusza dopiero po kliknięciu, patrz showAiList
    } catch (e) {
      setError(t.import.errorRead(e?.message || 'Spróbuj ponownie'))
      setParsing(false)
    }
  }

  const handleFileInput = (e) => {
    handleFile(e.target.files[0])
    e.target.value = '' // nie trzymamy odwołania do pliku z wyciągiem
  }
  const handleDrop = (e) => { e.preventDefault(); handleFile(e.dataTransfer.files[0]) }

  // Starsze wpisy mogą mieć w opisie numer, który teraz usuwamy, więc porównujemy po oczyszczeniu
  const known = useMemo(() => new Set(expenses.map((e) =>
    `${e.date}|${Number(e.amount).toFixed(2)}|${redactNumbers(e.description)}`)), [expenses])
  const isDuplicate = (tx) => known.has(`${tx.date}|${tx.amount.toFixed(2)}|${redactNumbers(tx.description)}`)

  // Po imporcie czyścimy z pamięci całą listę z wyciągu, także przychody i pominięte pozycje
  const clearStatement = () => {
    setTransactions([]); setSelected({}); setCats({}); setShowAiList(false)
    autoCatsRef.current = {}
  }

  const handleImport = () => {
    let count = 0, skipped = 0
    const importedDates = []
    const cacheEntries = {}
    transactions.forEach((tx, i) => {
      if (!selected[i]) return
      if (!tx.isExpense || tx.isInternal) return
      if (isDuplicate(tx)) { skipped++; return }
      const finalCat = cats[i] || tx.category
      addExpense({
        amount: tx.amount,
        description: tx.description,
        category: finalCat,
        date: tx.date,
        ...(finalCat !== autoCatsRef.current[i] && { categoryChosenAt: Date.now() }),
      })
      const key = (tx.description || '').toLowerCase().trim()
      if (key && finalCat && finalCat !== 'other') cacheEntries[key] = finalCat
      importedDates.push(new Date(tx.date))
      count++
    })
    if (Object.keys(cacheEntries).length > 0) updateMerchantCache(cacheEntries)
    if (importedDates.length > 0) {
      importedDates.sort((a, b) => a - b)
      const from = localDateStr(importedDates[0])
      const to   = localDateStr(importedDates[importedDates.length - 1])
      setImportedRange({ from, to })
    }
    setImportedCount(count)
    setSkippedCount(skipped)
    clearStatement()
    setStep('success')
  }

  const getCat = (id) => allCategories.find((c) => c.id === id) || allCategories[allCategories.length - 1]

  const selectedCount = Object.values(selected).filter(Boolean).length

  // ── Upload screen ────────────────────────────────────────────
  if (step === 'upload') {
    return (
      <div className={styles.page}>
        <div className={styles.header}>
          <button className="back-home-btn" onClick={() => navigate('/expenses')} aria-label={t.nav.expenses}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M19 12H5M5 12l7 7M5 12l7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
          <h1 className={styles.title}>{t.import.title}</h1>
          <div style={{ width: 36 }} />
        </div>

        <div
          className={styles.dropZone}
          onDrop={handleDrop}
          onDragOver={(e) => e.preventDefault()}
          onClick={() => fileRef.current?.click()}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.txt"
            style={{ display: 'none' }}
            onChange={handleFileInput}
          />
          {parsing ? (
            <>
              <div className={styles.spinner} />
              <p className={styles.dropLabel}>{t.import.parsing}</p>
            </>
          ) : (
            <>
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" className={styles.dropIcon}>
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                <polyline points="17 8 12 3 7 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                <line x1="12" y1="3" x2="12" y2="15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
              </svg>
              <p className={styles.dropLabel}>{t.import.dropLabel}</p>
              <p className={styles.dropSub}>{t.import.dropSub}</p>
            </>
          )}
        </div>

        {error && <p className={styles.error}>{error}</p>}

        <div className={styles.privacyBadge}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          {t.import.privacy}
        </div>

        <div className={styles.infoCard}>
          <p className={styles.infoTitle}>{t.import.infoTitle}</p>
          {[t.import.infoStep1, t.import.infoStep2, t.import.infoStep3].map((step, i) => (
            <div key={i} className={styles.infoRow}>
              <span className={styles.infoBank}>{i + 1}</span>
              <span className={styles.infoStep}>{step}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  // ── Success screen ───────────────────────────────────────────
  if (step === 'success') {
    return (
      <div className={styles.page}>
        <div className={styles.successWrap}>
          <div className={styles.successIcon}>✅</div>
          <p className={styles.successTitle}>{t.import.successTitle(importedCount)}</p>
          <p className={styles.successSub}>{t.import.successSub}</p>
          <p className={styles.deleteFileTip}>{t.import.deleteFile}</p>
          {skippedCount > 0 && (
            <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>
              {t.import.duplicateSkipped(skippedCount)}
            </p>
          )}
          {importedRange && (
            <button
              className={styles.successBtn}
              onClick={() => navigate(`/statement-analysis?from=${importedRange.from}&to=${importedRange.to}`)}
            >
              {t.import.analyzeBtn}
            </button>
          )}
          <button className={importedRange ? styles.successBtnSecondary : styles.successBtn} onClick={() => navigate('/expenses')}>
            {t.import.seeExpenses}
          </button>
          <button className={styles.successBtnSecondary} onClick={() => {
            setStep('upload'); clearStatement(); setError(''); setImportedRange(null); setAiStatus('')
          }}>
            {t.import.importAnother}
          </button>
        </div>
      </div>
    )
  }

  // ── Summary screen ───────────────────────────────────────────
  if (step === 'summary') {
    const expenseCount  = transactions.filter((tx) => tx.isExpense && !tx.isInternal).length
    const incomeCount   = transactions.filter((tx) => !tx.isExpense).length
    const internalCount = transactions.filter((tx) => tx.isInternal).length

    const totalAmount = transactions.reduce((sum, tx, i) => {
      if (tx.isExpense && !tx.isInternal && selected[i]) sum += tx.amount
      return sum
    }, 0)

    // Category breakdown (using live cats state — updates as AI runs)
    const breakdown = {}
    transactions.forEach((tx, i) => {
      if (!tx.isExpense || tx.isInternal) return
      const catId = cats[i] || tx.category || 'other'
      if (!breakdown[catId]) breakdown[catId] = { count: 0, amount: 0 }
      breakdown[catId].count++
      breakdown[catId].amount += tx.amount
    })
    const sortedBreakdown = Object.entries(breakdown).sort((a, b) => b[1].count - a[1].count)
    const maxCount = sortedBreakdown[0]?.[1].count || 1
    const otherCount = breakdown['other']?.count || 0
    // AI tylko w wersji web, z własnym kluczem i po kliknięciu
    const apiKey = !isNative() && settings?.geminiApiKey?.trim()
    const aiNames = apiKey && aiStatus === 'nokey' ? namesForAi(transactions, merchantCache) : []

    return (
      <div className={styles.page}>
        <div className={styles.header}>
          <button className="back-home-btn" onClick={() => { setStep('upload'); clearStatement(); setAiStatus('') }} aria-label={t.common.back}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M19 12H5M5 12l7 7M5 12l7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
          <div>
            <h1 className={styles.title}>Gotowe do importu</h1>
            {aiLoading ? (
              <p className={styles.subtitle} style={{ color: 'var(--accent-blue)' }}>
                ✨ AI kategoryzuje...
              </p>
            ) : aiStatus.startsWith('ok:') ? (
              <p className={styles.subtitle} style={{ color: '#30d158' }}>
                ✓ AI poprawiło {aiStatus.slice(3)} kategorii
              </p>
            ) : aiStatus.startsWith('error:') ? (
              <p className={styles.subtitle} style={{ color: '#ff453a' }}>
                AI błąd: {aiStatus.slice(6)}
              </p>
            ) : aiStatus === 'nokey' ? (
              <p className={styles.subtitle} style={{ color: 'var(--text-tertiary)' }}>
                {remembered > 0 ? `Zapamiętane kategorie: ${remembered}` : 'Kategoryzacja automatyczna'}
              </p>
            ) : aiStatus === 'none' ? (
              <p className={styles.subtitle} style={{ color: 'var(--text-tertiary)' }}>
                Wszystko skategoryzowane
              </p>
            ) : (
              <p className={styles.subtitle} style={{ color: 'var(--text-tertiary)' }}>
                Gotowe
              </p>
            )}
          </div>
          <div style={{ width: 36 }} />
        </div>

        {/* Big stat */}
        <div className={styles.summaryStats}>
          <p className={styles.summaryStatAmount}>{formatAmount(totalAmount)}</p>
          <p className={styles.summaryStatLabel}>
            {expenseCount} wydatków
            {incomeCount > 0 && ` · ${incomeCount} przychodów`}
            {internalCount > 0 && ` · ${internalCount} wewnętrznych`}
          </p>
        </div>

        {/* Category breakdown */}
        <div className={styles.breakdownList}>
          {sortedBreakdown.map(([catId, { count, amount }]) => {
            const cat = getCat(catId)
            const pct = expenseCount > 0 ? Math.round((count / expenseCount) * 100) : 0
            return (
              <div key={catId} className={styles.breakdownRow}>
                <div className={styles.breakdownIcon} style={{ background: cat.color + '22' }}>
                  {cat.icon}
                </div>
                <div className={styles.breakdownInfo}>
                  <div className={styles.breakdownMeta}>
                    <span className={styles.breakdownName}>{cat.label}</span>
                    <span className={styles.breakdownCount}>{count} · {pct}%</span>
                  </div>
                  <div className={styles.breakdownBar}>
                    <div
                      className={styles.breakdownFill}
                      style={{
                        width: `${(count / maxCount) * 100}%`,
                        background: catId === 'other' ? 'var(--text-tertiary)' : cat.color,
                      }}
                    />
                  </div>
                </div>
                <span className={styles.breakdownAmount}>{formatAmount(amount)}</span>
              </div>
            )
          })}
        </div>

        {otherCount > 0 && !aiLoading && (
          <p className={styles.otherHint}>
            {otherCount === expenseCount
              ? 'Nie rozpoznano żadnych kategorii — możesz przypisać je ręcznie.'
              : `${otherCount} transakcji bez kategorii — możesz przypisać je ręcznie.`}
          </p>
        )}

        {aiNames.length > 0 && !showAiList && (
          <button className={styles.reviewBtn} onClick={() => setShowAiList(true)}>
            Zapytaj AI o {aiNames.length} nierozpoznanych sklepów
          </button>
        )}
        {aiNames.length > 0 && showAiList && (
          <div className={styles.aiConsent}>
            <p className={styles.aiConsentTitle}>Do Google zostaną wysłane tylko te nazwy</p>
            <ul className={styles.aiConsentList}>
              {aiNames.map((name) => <li key={name}>{name}</li>)}
            </ul>
            <p className={styles.aiConsentNote}>Bez kwot, dat i przelewów.</p>
            <div className={styles.aiConsentBtns}>
              <button className={styles.reviewBtn} onClick={() => setShowAiList(false)}>Nie wysyłaj</button>
              <button className={styles.reviewBtn} onClick={() => { setShowAiList(false); runAi(transactions, apiKey) }}>Wyślij</button>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className={styles.summaryFooter}>
          <button
            className={styles.importBtn}
            onClick={handleImport}
            disabled={selectedCount === 0 || aiLoading}
          >
            {aiLoading ? '⏳ Kategoryzuję...' : `Importuj ${selectedCount} wydatków`}
          </button>
          <button className={styles.reviewBtn} onClick={() => setStep('preview')}>
            Przejrzyj i edytuj kategorie
          </button>
        </div>
      </div>
    )
  }

  // ── Preview screen ───────────────────────────────────────────
  const expenseCountP  = transactions.filter((tx) => tx.isExpense && !tx.isInternal).length
  const incomeCountP   = transactions.filter((tx) => !tx.isExpense).length
  const internalCountP = transactions.filter((tx) => tx.isInternal).length

  const visible = transactions
    .map((tx, i) => ({ ...tx, _i: i }))
    .filter((tx) => {
      if (filterMode === 'expenses') return tx.isExpense && !tx.isInternal
      if (filterMode === 'income')   return !tx.isExpense
      if (filterMode === 'internal') return tx.isInternal
      return true
    })

  const toggleAll = (val) => {
    const next = { ...selected }
    visible.forEach((tx) => {
      if (tx.isExpense && !tx.isInternal) next[tx._i] = val
    })
    setSelected(next)
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <button className="back-home-btn" onClick={() => setStep('summary')} aria-label={t.common.back}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M19 12H5M5 12l7 7M5 12l7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
        <div>
          <h1 className={styles.title}>{t.import.previewTitle}</h1>
          {aiLoading ? (
            <p className={styles.subtitle} style={{ color: 'var(--accent-blue)' }}>
              ✨ AI kategoryzuje {aiStatus.startsWith('loading:') ? aiStatus.slice(8) : ''}...
            </p>
          ) : aiStatus.startsWith('ok:') ? (
            <p className={styles.subtitle} style={{ color: '#30d158' }}>
              ✓ AI poprawiło {aiStatus.slice(3)} kategorii
            </p>
          ) : aiStatus.startsWith('error:') ? (
            <p className={styles.subtitle} style={{ color: '#ff453a' }}>
              AI błąd: {aiStatus.slice(6)}
            </p>
          ) : aiStatus === 'none' ? (
            <p className={styles.subtitle} style={{ color: 'var(--text-tertiary)' }}>AI: brak transakcji "inne" do kategoryzacji</p>
          ) : aiStatus === 'nokey' ? (
            <p className={styles.subtitle} style={{ color: 'var(--text-tertiary)' }}>Tylko dopasowanie słów kluczowych</p>
          ) : (
            <p className={styles.subtitle}>{t.import.previewSub}</p>
          )}
        </div>
        <div style={{ width: 36 }} />
      </div>

      <div className={styles.filterTabs}>
        {[
          { id: 'expenses', label: t.import.tabExpenses(expenseCountP) },
          { id: 'income',   label: t.import.tabIncome(incomeCountP) },
          ...(internalCountP > 0 ? [{ id: 'internal', label: t.import.tabInternal(internalCountP) }] : []),
          { id: 'all',      label: t.import.tabAll(transactions.length) },
        ].map((f) => (
          <button
            key={f.id}
            className={`${styles.filterTab} ${filterMode === f.id ? styles.filterTabActive : ''}`}
            onClick={() => setFilterMode(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className={styles.bulkRow}>
        <span className={styles.bulkCount}>{t.import.selectedCount(selectedCount)}</span>
        <div className={styles.bulkBtns}>
          <button className={styles.bulkBtn} onClick={() => toggleAll(true)}>{t.import.selectAll}</button>
          <button className={styles.bulkBtn} onClick={() => toggleAll(false)}>{t.import.deselectAll}</button>
        </div>
      </div>

      <div className={styles.list}>
        {visible.length === 0 ? (
          <div className={styles.empty}>
            <span>🔍</span>
            <p>{t.import.noTransactions}</p>
          </div>
        ) : (
          visible.map((tx) => {
            const cat = getCat(cats[tx._i])
            const isIncome = !tx.isExpense
            const isChecked = !!selected[tx._i]
            const dup = isDuplicate(tx)
            return (
              <div
                key={tx._i}
                className={`${styles.txRow} ${isIncome ? styles.txRowIncome : !isChecked ? styles.txRowDimmed : ''}`}
                onClick={isIncome ? undefined : () => setSelected((s) => ({ ...s, [tx._i]: !s[tx._i] }))}
                style={isIncome ? { cursor: 'default' } : undefined}
              >
                {isIncome ? (
                  <div className={styles.incomeBadge}>↓</div>
                ) : (
                  <div className={`${styles.checkbox} ${isChecked ? styles.checkboxChecked : ''}`}>
                    {isChecked && (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                        <polyline points="20 6 9 17 4 12" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    )}
                  </div>
                )}

                <div className={styles.txCatBadge} style={{ background: cat.color + '22' }}>
                  <span>{cat.icon}</span>
                </div>

                <div className={styles.txInfo}>
                  <p className={styles.txDesc}>{tx.description}</p>
                  <p className={styles.txDate}>
                    {formatDate(tx.date)}
                    {dup && <span style={{ color: 'var(--text-tertiary)', marginLeft: 6, fontSize: 11 }}>duplikat</span>}
                    {isIncome && <span style={{ color: '#30d158', marginLeft: 6, fontSize: 11 }}>przychód</span>}
                  </p>
                </div>

                <div className={styles.txRight}>
                  <p className={styles.txAmount} style={{ color: isIncome ? '#30d158' : '#ff453a' }}>
                    {isIncome ? '+' : '-'}{formatAmount(tx.amount)}
                  </p>
                  {!isIncome && (
                    <select
                      className={styles.catSelect}
                      value={cats[tx._i] || 'other'}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        e.stopPropagation()
                        setCats((c) => ({ ...c, [tx._i]: e.target.value }))
                      }}
                    >
                      {allCategories.map((c) => (
                        <option key={c.id} value={c.id}>{c.icon} {c.label}</option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>

      <div className={styles.footer}>
        <button
          className={styles.importBtn}
          onClick={handleImport}
          disabled={selectedCount === 0}
        >
          {t.import.importBtn(selectedCount)}
        </button>
      </div>
    </div>
  )
}
