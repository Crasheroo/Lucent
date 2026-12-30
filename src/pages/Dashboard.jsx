import React, { useMemo, useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import useStore from '../store/useStore.js'
import { CATEGORIES, CURRENCIES, formatDate } from '../utils/constants.js'
import { useTranslation } from '../hooks/useTranslation.js'
import { useFormatCurrency } from '../hooks/useFormatCurrency.js'
import { localDateStr } from '../utils/dates.js'
import { getPayPeriod } from '../utils/payPeriod.js'
import QuickAddModal from '../components/QuickAddModal.jsx'
import OnboardingChecklist from '../components/OnboardingChecklist.jsx'
import styles from './Dashboard.module.css'

export default function Dashboard() {
  const navigate = useNavigate()
  const { profile, expenses, goals, monthlySalaries, customCategories,
          getMonthlyRecurringTotal, getSalaryForMonth,
          setMonthlySalary, addToGoal, settings, streak, updateStreak,
          workEntries, addWorkEntry, editWorkEntry } = useStore()
  const t = useTranslation()
  const fmt = useFormatCurrency()
  const currencySymbol = CURRENCIES.find(c => c.code === (settings?.currency || 'PLN'))?.symbol || 'zł'
  const allCategories = [...CATEGORIES, ...(customCategories || [])]
  const getCat = (id) => allCategories.find((c) => c.id === id) || CATEGORIES[CATEGORIES.length - 1]

  const [showSalaryModal, setShowSalaryModal] = useState(false)
  const [salaryInput, setSalaryInput] = useState('')
  const [showQuickAdd, setShowQuickAdd] = useState(false)
  const [showGoalAdd, setShowGoalAdd] = useState(false)
  const [goalAddInput, setGoalAddInput] = useState('')
  const [showHoursModal, setShowHoursModal] = useState(false)
  const [hoursInput, setHoursInput] = useState('')

  const now = new Date()
  const monthName = t.months[now.getMonth()]
  const payPeriod = getPayPeriod(now, profile?.salaryDay ?? 1)
  const periodYear  = payPeriod.start.getFullYear()
  const periodMonth = payPeriod.start.getMonth()

  const currentSalary = getSalaryForMonth(periodYear, periodMonth)
  const salarySetThisMonth = (monthlySalaries || []).some(
    (ms) => ms.year === periodYear && ms.month === periodMonth
  )

  const monthExpenses = useMemo(() => {
    return expenses.filter(e => {
      const d = new Date(e.date)
      return d >= payPeriod.start && d <= payPeriod.end
    })
  }, [expenses, payPeriod.start.getTime(), payPeriod.end.getTime()])

  const recurringTotal = getMonthlyRecurringTotal()
  const expensesTotal  = monthExpenses.reduce((s, e) => s + e.amount, 0)
  const totalSpent     = expensesTotal + recurringTotal
  const remaining      = currentSalary - totalSpent
  const spentPercent   = currentSalary > 0 ? Math.min((totalSpent / currentSalary) * 100, 100) : 0

  const daysInPeriod = Math.max(1, Math.round((payPeriod.end - payPeriod.start) / 86_400_000) + 1)
  const dailyBudget  = currentSalary > 0 ? currentSalary / daysInPeriod : 0
  const todayStr     = localDateStr(now)
  const todayWorkEntry = useMemo(() => (workEntries || []).find(e => e.date.slice(0, 10) === todayStr), [workEntries, todayStr])
  const todaySpent   = monthExpenses.filter(e => localDateStr(e.date) === todayStr).reduce((s, e) => s + e.amount, 0)
  const dailyRemaining = dailyBudget - todaySpent
  const daysUntilPay = Math.max(0, Math.round((payPeriod.end - now) / 86_400_000))

  useEffect(() => {
    if (currentSalary === 0) return
    const today = new Date()
    const tStr  = localDateStr(today)
    if ((streak?.lastCheckedDate || '') >= tStr) return

    const yest  = new Date(today); yest.setDate(yest.getDate() - 1)
    const yStr  = localDateStr(yest)
    const ySpent = expenses
      .filter(e => localDateStr(e.date) === yStr)
      .reduce((s, e) => s + e.amount, 0)

    const consecutive = streak?.lastCheckedDate === yStr
    const underBudget = ySpent <= dailyBudget
    const newCount    = consecutive && underBudget ? (streak?.count || 0) + 1 : 0

    updateStreak({
      count:           newCount,
      longest:         Math.max(newCount, streak?.longest || 0),
      lastCheckedDate: tStr,
    })
  }, [currentSalary])

  const budgetRingColor = spentPercent < 70 ? '#30d158' : spentPercent <= 85 ? '#ff9f0a' : '#ff453a'

  const txCount = monthExpenses.length
  const txLabel = txCount === 1 ? 'transakcja' : txCount >= 2 && txCount <= 4 ? 'transakcje' : 'transakcji'

  const expenseMsg = useMemo(() => {
    if (txCount === 0 && currentSalary === 0) return 'Brak wydatków w tym miesiącu 🎉'
    if (txCount === 0 && currentSalary > 0) return `Brak wydatków — zostało ${fmt(remaining)} w budżecie`
    const spentPart = `Wydałeś już ${fmt(expensesTotal)} (${txCount} ${txLabel})`
    if (currentSalary === 0) return spentPart
    if (spentPercent >= 100) return `${spentPart} — budżet przekroczony o ${fmt(Math.abs(remaining))}!`
    if (spentPercent >= 85) return `${spentPart} — zostało tylko ${fmt(remaining)}, ostrożnie!`
    if (spentPercent >= 70) return `${spentPart} — zostało ${fmt(remaining)}, miej oko`
    return `${spentPart} — zostało ${fmt(remaining)}`
  }, [txCount, currentSalary, expensesTotal, txLabel, remaining, spentPercent, fmt])

  const handleSalarySave = () => {
    const val = Number(salaryInput)
    if (!isNaN(val) && val >= 0) setMonthlySalary(periodYear, periodMonth, val)
    setShowSalaryModal(false)
    setSalaryInput('')
  }

  const handleGoalAddSave = () => {
    const val = Number(goalAddInput)
    if (!isNaN(val) && val > 0 && topGoal) addToGoal(topGoal.id, val)
    setShowGoalAdd(false)
    setGoalAddInput('')
  }

  const recentExpenses = useMemo(() =>
    [...expenses].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5),
    [expenses]
  )

  const activeGoals = (goals || []).filter(g => g.currentAmount < g.targetAmount)
  const onboardingDone = salarySetThisMonth && expenses.length > 0 && (goals || []).length > 0
  const topGoal = activeGoals[0] || null
  const topGoalPct = topGoal ? Math.min((topGoal.currentAmount / topGoal.targetAmount) * 100, 100) : 0

  const streakCount = streak?.count || 0
  const streakLabel = streakCount === 1 ? 'dzień' : 'dni'

  const greeting = () => {
    const h = now.getHours()
    if (h < 12) return t.dashboard.goodMorning
    if (h < 18) return t.dashboard.hello
    return t.dashboard.goodEvening
  }

  return (
    <div className={styles.page}>
      {/* Header */}
      <div className={styles.header}>
        <div>
          <p className={styles.greeting}>{greeting()}{profile.name ? `, ${profile.name}` : ''}</p>
          <p className={styles.month}>{monthName} {now.getFullYear()}</p>
        </div>
        <button className={styles.settingsBtn} onClick={() => navigate('/settings')} aria-label="Ustawienia">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2"/>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
      </div>

      {/* Onboarding */}
      {!onboardingDone && (
        <OnboardingChecklist
          hasSalary={salarySetThisMonth}
          hasExpense={expenses.length > 0}
          hasGoal={(goals || []).length > 0}
        />
      )}

      {/* Budget bar */}
      <div className={styles.budgetSection}>
        <div className={styles.budgetBarHeader}>
          <span className={styles.budgetBarTitle}>Budżet — {monthName}</span>
          <span className={styles.budgetBarPct} style={{ color: budgetRingColor }}>
            {currentSalary > 0 ? `${spentPercent.toFixed(0)}%` : '—'}
          </span>
        </div>
        <div className={styles.budgetBarTrack}>
          <div
            className={styles.budgetBarFill}
            style={{ width: `${spentPercent}%`, background: budgetRingColor }}
          />
        </div>
        <div className={styles.budgetBarLabels}>
          <span className={styles.budgetBarLabel}>
            Wydano <strong>{fmt(totalSpent)}</strong>
          </span>
          {currentSalary > 0 ? (
            <span className={styles.budgetBarLabel}>
              Zostało <strong style={{ color: budgetRingColor }}>{fmt(remaining)}</strong>
            </span>
          ) : (
            <button
              className={styles.budgetBarSetBtn}
              onClick={() => { setSalaryInput(''); setShowSalaryModal(true) }}
            >
              Wpisz wypłatę
            </button>
          )}
        </div>
      </div>

      {/* Stat cards */}
      <div className={styles.statsRow}>
        {/* Today */}
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Dziś</span>
          {currentSalary > 0 ? (
            <>
              <span className={styles.statValue} style={{ color: dailyRemaining >= 0 ? 'var(--text-primary)' : '#ff453a' }}>
                {fmt(Math.abs(dailyRemaining))}
              </span>
              <span className={styles.statSub}>{dailyRemaining >= 0 ? 'zostało' : 'przekroczono'}</span>
            </>
          ) : (
            <>
              <span className={styles.statValue} style={{ color: 'var(--text-tertiary)' }}>—</span>
              <span className={styles.statSub}>brak wypłaty</span>
            </>
          )}
        </div>

        {/* Goal */}
        <div
          className={styles.statCard}
          style={{ cursor: 'pointer' }}
          onClick={() => topGoal ? (setGoalAddInput(''), setShowGoalAdd(true)) : navigate('/goals')}
        >
          <span className={styles.statLabel}>
            Cel{topGoal ? <span className={styles.statLabelAccent}> · Odkładam</span> : ''}
          </span>
          {topGoal ? (
            <>
              <span className={styles.statValue} style={{ color: topGoal.color }}>{topGoalPct.toFixed(0)}%</span>
              <span className={styles.statSub}>{topGoal.name}</span>
            </>
          ) : (
            <>
              <span className={styles.statValueAccent}>+</span>
              <span className={styles.statSub}>Dodaj cel</span>
            </>
          )}
        </div>

        {/* Days until payday */}
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Do wypłaty</span>
          <span className={styles.statValue}>{daysUntilPay}</span>
          <span className={styles.statSub}>{daysUntilPay === 1 ? 'dzień' : 'dni'}</span>
        </div>
      </div>

      {/* Lucent expense message */}
      <div className={styles.expenseMsg}>
        <img
          src={`${import.meta.env.BASE_URL}logo.png`}
          alt="Lucent"
          className={styles.expenseMsgAvatar}
        />
        <div className={styles.expenseMsgBubble}>
          {expenseMsg}
        </div>
      </div>

      {/* Quick action chips */}
      <div className={styles.quickActions}>
        <button className={styles.chipPrimary} onClick={() => setShowQuickAdd(true)}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
            <line x1="12" y1="5" x2="12" y2="19" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
            <line x1="5" y1="12" x2="19" y2="12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
          </svg>
          {t.dashboard.addExpense}
        </button>
        <button className={styles.chipSecondary} onClick={() => { setHoursInput(''); setShowHoursModal(true) }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8"/>
            <path d="M12 7v5l3 3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
          </svg>
          Godziny
        </button>
        <button
          className={styles.chipSecondary}
          onClick={() => { setSalaryInput(String(currentSalary || '')); setShowSalaryModal(true) }}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Wypłata
        </button>
      </div>

      {/* Streak — minimal */}
      {currentSalary > 0 && streakCount > 0 && (
        <div className={styles.streakMini}>
          <span>🔥</span>
          <span>{streakCount} {streakLabel} pod limitem dziennym</span>
          {(streak?.longest || 0) > streakCount && (
            <span className={styles.streakRecord}>Rekord: {streak.longest}</span>
          )}
        </div>
      )}

      {/* Recent transactions */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <p className={styles.sectionTitle}>{t.dashboard.recentTransactions}</p>
          <button className={styles.seeAll} onClick={() => navigate('/expenses')}>
            {t.dashboard.seeAll}
          </button>
        </div>
        {recentExpenses.length === 0 ? (
          <div className={styles.empty}>
            <span>🎯</span>
            <p>{t.dashboard.noExpenses}</p>
          </div>
        ) : (
          <div className={styles.expenseList}>
            {recentExpenses.map((e) => {
              const cat = getCat(e.category)
              return (
                <div key={e.id} className={styles.expenseRow}>
                  <div className={styles.expenseCat} style={{ background: cat.color + '22' }}>
                    <span>{cat.icon}</span>
                  </div>
                  <div className={styles.expenseInfo}>
                    <p className={styles.expenseName}>{e.description || cat.label}</p>
                    <p className={styles.expenseDate}>{formatDate(e.date)}</p>
                  </div>
                  <p className={styles.expenseAmount}>-{fmt(e.amount)}</p>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {showQuickAdd && <QuickAddModal onClose={() => setShowQuickAdd(false)} />}

      {/* Salary modal */}
      {showSalaryModal && (
        <div className={styles.modalBackdrop} onClick={() => setShowSalaryModal(false)}>
          <div className={styles.modalSheet} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHandle} />
            <p className={styles.modalTitle}>Wypłata — {monthName}</p>
            <p className={styles.modalHint}>Wpisz całość: podstawa + premie + nadgodziny</p>
            <div className={styles.modalAmountRow}>
              <span className={styles.modalCurrency}>{currencySymbol}</span>
              <input
                className={styles.modalAmountInput}
                type="number"
                inputMode="decimal"
                placeholder="0"
                value={salaryInput}
                onChange={e => setSalaryInput(e.target.value)}
                autoFocus
                onKeyDown={e => e.key === 'Enter' && handleSalarySave()}
              />
            </div>
            <div className={styles.modalActions}>
              <button className={styles.modalCancel} onClick={() => setShowSalaryModal(false)}>Anuluj</button>
              <button className={styles.modalSave} onClick={handleSalarySave}>Zapisz</button>
            </div>
          </div>
        </div>
      )}

      {/* Goal add modal */}
      {showGoalAdd && topGoal && (
        <div className={styles.modalBackdrop} onClick={() => setShowGoalAdd(false)}>
          <div className={styles.modalSheet} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHandle} />
            <p className={styles.modalTitle}>{topGoal.icon} {topGoal.name}</p>
            <p className={styles.modalHint}>Ile odkładasz tym razem?</p>
            <div className={styles.modalAmountRow}>
              <span className={styles.modalCurrency}>{currencySymbol}</span>
              <input
                className={styles.modalAmountInput}
                type="number"
                inputMode="decimal"
                placeholder="0"
                value={goalAddInput}
                onChange={e => setGoalAddInput(e.target.value)}
                autoFocus
                onKeyDown={e => e.key === 'Enter' && handleGoalAddSave()}
              />
            </div>
            <p className={styles.modalGoalProgress}>
              Zebrano: {fmt(topGoal.currentAmount)} z {fmt(topGoal.targetAmount)}
            </p>
            <div className={styles.modalActions}>
              <button className={styles.modalCancel} onClick={() => setShowGoalAdd(false)}>Anuluj</button>
              <button className={styles.modalSave} style={{ background: topGoal.color }} onClick={handleGoalAddSave}>Dodaj</button>
            </div>
          </div>
        </div>
      )}

      {/* Hours quick-add modal */}
      {showHoursModal && (
        <div className={styles.modalBackdrop} onClick={() => setShowHoursModal(false)}>
          <div className={styles.modalSheet} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHandle} />
            <p className={styles.modalTitle}>Godziny pracy — dziś</p>
            <p className={styles.modalHint}>
              {todayWorkEntry
                ? `Wpisano już ${todayWorkEntry.hours}h — edytujesz wpis`
                : `${now.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' })}`}
            </p>
            <div className={styles.hoursChips}>
              {[4, 6, 7, 8, 10, 12].map(h => (
                <button
                  key={h}
                  className={hoursInput === String(h) ? styles.hoursChipActive : styles.hoursChip}
                  onClick={() => setHoursInput(String(h))}
                >
                  {h}h
                </button>
              ))}
            </div>
            <input
              className={styles.modalAmountInput}
              type="number"
              inputMode="decimal"
              step="0.5"
              placeholder="lub wpisz"
              value={hoursInput}
              onChange={e => setHoursInput(e.target.value)}
              style={{ fontSize: 38, width: '100%', marginTop: 12 }}
            />
            <div className={styles.modalActions}>
              <button className={styles.modalCancel} onClick={() => navigate('/work-hours')}>Pełny widok</button>
              <button
                className={styles.modalSave}
                onClick={() => {
                  const h = parseFloat(hoursInput)
                  if (isNaN(h) || h <= 0) return
                  if (todayWorkEntry) editWorkEntry(todayWorkEntry.id, { ...todayWorkEntry, hours: h })
                  else addWorkEntry({ date: todayStr, hours: h, note: '' })
                  setShowHoursModal(false)
                }}
              >
                Zapisz
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
