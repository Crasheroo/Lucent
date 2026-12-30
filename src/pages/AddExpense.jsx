import React, { useState, useRef, useEffect, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import useStore from '../store/useStore.js'
import { CATEGORIES, CURRENCIES } from '../utils/constants.js'
import { localDateStr, dateInputToISO } from '../utils/dates.js'
import { buildMemory, suggestCategory } from '../services/merchants.js'
import { scanReceipt } from '../services/ocr.js'
import { useTranslation } from '../hooks/useTranslation.js'
import styles from './AddExpense.module.css'

function ChevronRight() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
      <path d="M9 18l6-6-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
}

export default function AddExpense() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const t = useTranslation()
  const { addExpense, customCategories, settings, expenses, merchantCache } = useStore()
  const currencyCode = settings?.currency || 'PLN'
  const currencySymbol = CURRENCIES.find((c) => c.code === currencyCode)?.symbol || 'zł'
  const fileRef = useRef(null)
  const allCategories = [...CATEGORIES, ...customCategories]

  const [view, setView] = useState('picker') // 'picker' | 'form'
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('food')
  const [categoryChosen, setCategoryChosen] = useState(false) // wybrana ręcznie
  const [date, setDate] = useState(localDateStr())
  const [scanning, setScanning] = useState(false)
  const [scanProgress, setScanProgress] = useState(0)
  const [scanResult, setScanResult] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (searchParams.get('scan') === '1') {
      const id = setTimeout(() => fileRef.current?.click(), 100)
      return () => clearTimeout(id)
    }
  }, [])


  // Podpowiada kategorię z historii i nazwy sklepu, dopóki użytkownik sam jej nie wybierze
  const memory = useMemo(
    () => buildMemory(expenses, new Set([...CATEGORIES, ...(customCategories || [])].map((c) => c.id)), merchantCache),
    [expenses, customCategories, merchantCache]
  )
  const changeDescription = (text) => {
    setDescription(text)
    if (categoryChosen) return
    const suggested = suggestCategory(text, memory)
    if (suggested) setCategory(suggested)
  }
  const chooseCategory = (id) => {
    setCategory(id)
    setCategoryChosen(true)
  }

  const handleBack = () => {
    if (view === 'form') { setView('picker'); setError(''); setScanResult(null) }
    else navigate(-1)
  }

  const handleSubmit = () => {
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      setError(t.addExpense.errorAmount)
      return
    }
    addExpense({
      amount: Number(amount),
      description: description.trim() || allCategories.find((c) => c.id === category)?.label || 'Wydatek',
      category,
      ...(categoryChosen && { categoryChosenAt: Date.now() }),
      date: dateInputToISO(date || localDateStr()),
    })
    navigate(-1)
  }

  const handleScan = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    setScanning(true)
    setError('')
    setScanProgress(0)
    setScanResult(null)
    setView('form')

    try {
      const base64 = await new Promise((res, rej) => {
        const reader = new FileReader()
        reader.onload = () => res(reader.result.split(',')[1])
        reader.onerror = rej
        reader.readAsDataURL(file)
      })

      const result = await scanReceipt(base64, file.type, setScanProgress)

      if (result) {
        setScanResult(result)
        if (result.total > 0) setAmount(String(result.total))
        if (result.store) setDescription(result.store)
        const suggested = suggestCategory(result.store, memory) || result.category
        if (suggested) setCategory(suggested)
        if (result.date) setDate(result.date)
      } else {
        setError(t.addExpense.errorScan)
      }
    } catch (err) {
      setError('Błąd skanowania: ' + (err?.message || 'Spróbuj ponownie'))
    } finally {
      setScanning(false)
      setScanProgress(0)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <button className={styles.back} onClick={handleBack}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path d="M19 12H5M5 12L12 19M5 12L12 5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
        <h1 className={styles.title}>{t.addExpense.title}</h1>
        <div style={{ width: 40 }} />
      </div>

      {/* ── Picker ───────────────────────────────────── */}
      {view === 'picker' && (
        <div className={styles.picker}>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleScan}
            style={{ display: 'none' }}
          />

          <button className={styles.pickCard} onClick={() => setView('form')}>
            <div className={styles.pickIconWrap} style={{ background: 'rgba(10,132,255,0.12)' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path d="M12 20h9" stroke="#0a84ff" strokeWidth="2" strokeLinecap="round"/>
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" stroke="#0a84ff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <div className={styles.pickText}>
              <span className={styles.pickTitle}>Wpisz ręcznie</span>
              <span className={styles.pickSub}>Kwota, kategoria, data</span>
            </div>
            <ChevronRight />
          </button>

          <button className={styles.pickCard} onClick={() => fileRef.current?.click()}>
            <div className={styles.pickIconWrap} style={{ background: 'rgba(48,209,88,0.12)' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" stroke="#30d158" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                <circle cx="12" cy="13" r="4" stroke="#30d158" strokeWidth="1.8"/>
              </svg>
            </div>
            <div className={styles.pickText}>
              <span className={styles.pickTitle}>Skanuj paragon</span>
              <span className={styles.pickSub}>Zdjęcie → dane automatycznie</span>
            </div>
            <ChevronRight />
          </button>

          <button className={styles.pickCard} onClick={() => navigate('/import')}>
            <div className={styles.pickIconWrap} style={{ background: 'rgba(255,159,10,0.12)' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke="#ff9f0a" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                <polyline points="14 2 14 8 20 8" stroke="#ff9f0a" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                <line x1="12" y1="18" x2="12" y2="12" stroke="#ff9f0a" strokeWidth="1.8" strokeLinecap="round"/>
                <polyline points="9 15 12 12 15 15" stroke="#ff9f0a" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <div className={styles.pickText}>
              <span className={styles.pickTitle}>Importuj z banku</span>
              <span className={styles.pickSub}>CSV z mBank, PKO BP, ING…</span>
            </div>
            <ChevronRight />
          </button>

          <div className={styles.privacyNote}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            Zdjęcia paragonów i pliki z banku są odczytywane na Twoim urządzeniu
          </div>
        </div>
      )}

      {/* ── Form ─────────────────────────────────────── */}
      {view === 'form' && (
        <>
          {scanning && (
            <div className={styles.scanProgress}>
              <div className={styles.scanProgressBar}>
                <div className={styles.scanProgressFill} style={{ width: `${scanProgress}%` }} />
              </div>
              <span className={styles.scanProgressLabel}>{t.addExpense.scanning(scanProgress)}</span>
            </div>
          )}

          {scanResult && !scanning && (
            <div className={styles.scanSuccess}>
              <span>✅</span>
              <div>
                <p className={styles.scanStore}>{scanResult.store || t.addExpense.scanned}</p>
                {scanResult.items?.length > 0 && (
                  <p className={styles.scanItems}>{t.addExpense.itemsDetected(scanResult.items.length)}</p>
                )}
              </div>
            </div>
          )}

          {error && <p className={styles.error}>{error}</p>}

          <div className={styles.form}>
            <div className={styles.amountWrap}>
              <span className={styles.amountPrefix}>{currencySymbol}</span>
              <input
                className={styles.amountInput}
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))}
                autoFocus={!scanResult}
              />
            </div>

            <div className={styles.field}>
              <label className={styles.fieldLabel}>{t.common.description}</label>
              <input
                className={styles.fieldInput}
                type="text"
                placeholder={t.addExpense.descPlaceholder}
                value={description}
                onChange={(e) => changeDescription(e.target.value)}
              />
            </div>

            <div className={styles.field}>
              <label className={styles.fieldLabel}>{t.common.date}</label>
              <input
                className={styles.fieldInput}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>

            <div className={styles.field}>
              <label className={styles.fieldLabel}>{t.common.category}</label>
              <div className={styles.categories}>
                {allCategories.map((cat) => (
                  <button
                    key={cat.id}
                    className={`${styles.catBtn} ${category === cat.id ? styles.catBtnActive : ''}`}
                    style={category === cat.id ? { borderColor: cat.color, background: cat.color + '22' } : {}}
                    onClick={() => chooseCategory(cat.id)}
                  >
                    <span>{cat.icon}</span>
                    <span>{cat.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className={styles.footer}>
            <button className={styles.submitBtn} onClick={handleSubmit} disabled={scanning}>
              {t.addExpense.addBtn}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
