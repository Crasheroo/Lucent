import React, { useState, useEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import useStore from '../store/useStore.js'
import { buildMemory, suggestCategory } from '../services/merchants.js'
import { CATEGORIES, CURRENCIES } from '../utils/constants.js'
import styles from './QuickAddModal.module.css'

function ChevronRight() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
      <path d="M9 18l6-6-6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
}

export default function QuickAddModal({ onClose }) {
  const navigate = useNavigate()
  const { addExpense, customCategories, settings, expenses, merchantCache } = useStore()
  const currencyCode = settings?.currency || 'PLN'
  const currencySymbol = CURRENCIES.find((c) => c.code === currencyCode)?.symbol || 'zł'
  const allCategories = [...CATEGORIES, ...(customCategories || [])]

  const [view, setView] = useState('picker') // 'picker' | 'form'
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('food')
  const [categoryChosen, setCategoryChosen] = useState(false) // wybrana ręcznie
  const [error, setError] = useState('')
  const amountRef = useRef(null)

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = '' }
  }, [])

  useEffect(() => {
    if (view === 'form') {
      const id = setTimeout(() => amountRef.current?.focus(), 150)
      return () => clearTimeout(id)
    }
  }, [view])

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

  // Podpowiedziana kategoria może być poza widocznym fragmentem listy
  useEffect(() => {
    document.querySelector(`[data-category="${category}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
  }, [category, view])

  const handleSave = () => {
    const val = Number(amount)
    if (!amount || isNaN(val) || val <= 0) { setError('Podaj kwotę'); return }
    addExpense({
      amount: val,
      description: description.trim() || allCategories.find((c) => c.id === category)?.label || 'Wydatek',
      category,
      ...(categoryChosen && { categoryChosenAt: Date.now() }),
      date: new Date().toISOString(),
    })
    onClose()
  }

  const goScan = () => { onClose(); navigate('/add-expense?scan=1') }
  const goImport = () => { onClose(); navigate('/import') }

  return createPortal(
    <div className={styles.backdrop} data-back-closes onClick={onClose}>
      <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
        <div className={styles.handle} />

        {view === 'picker' ? (
          <div className={styles.picker}>
            <button className={styles.pickRow} onClick={() => setView('form')}>
              <div className={styles.pickIcon} style={{ background: 'rgba(10,132,255,0.12)' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                  <path d="M12 20h9" stroke="#0a84ff" strokeWidth="2" strokeLinecap="round"/>
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" stroke="#0a84ff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
              <div className={styles.pickText}>
                <span className={styles.pickTitle}>Wpisz ręcznie</span>
                <span className={styles.pickSub}>Kwota, kategoria, opis</span>
              </div>
              <ChevronRight />
            </button>

            <div className={styles.divider} />

            <button className={styles.pickRow} onClick={goScan}>
              <div className={styles.pickIcon} style={{ background: 'rgba(48,209,88,0.12)' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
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

            <div className={styles.divider} />

            <button className={styles.pickRow} onClick={goImport}>
              <div className={styles.pickIcon} style={{ background: 'rgba(255,159,10,0.12)' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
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
          </div>
        ) : (
          <>
            <button className={styles.backRow} onClick={() => { setView('picker'); setError('') }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path d="M19 12H5M5 12l7 7M5 12l7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              Wpisz ręcznie
            </button>

            <div className={styles.amountRow}>
              <span className={styles.currency}>{currencySymbol}</span>
              <input
                ref={amountRef}
                className={styles.amountInput}
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={amount}
                onChange={(e) => { setAmount(e.target.value.replace(',', '.').replace(/[^\d.]/g, '')); setError('') }}
                onKeyDown={(e) => e.key === 'Enter' && handleSave()}
              />
            </div>

            {error && <p className={styles.error}>{error}</p>}

            <div className={styles.categories}>
              {allCategories.map((cat) => (
                <button
                  key={cat.id}
                  className={`${styles.catBtn} ${category === cat.id ? styles.catBtnActive : ''}`}
                  style={category === cat.id ? { borderColor: cat.color, background: cat.color + '22' } : {}}
                  data-category={cat.id}
                  onClick={() => chooseCategory(cat.id)}
                >
                  <span className={styles.catIcon}>{cat.icon}</span>
                  <span className={styles.catLabel}>{cat.label}</span>
                </button>
              ))}
            </div>

            <input
              className={styles.descInput}
              type="text"
              placeholder="Opis (opcjonalnie)"
              value={description}
              onChange={(e) => changeDescription(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSave()}
            />

            <div className={styles.actions}>
              <button className={styles.saveBtn} onClick={handleSave}>Zapisz</button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  )
}
