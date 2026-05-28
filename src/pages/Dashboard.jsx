import React, { useMemo, useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { PieChart, Pie, Cell } from 'recharts'
import useStore from '../store/useStore.js'
import { CATEGORIES, CURRENCIES, formatDate } from '../utils/constants.js'
import { useTranslation } from '../hooks/useTranslation.js'
import { useFormatCurrency } from '../hooks/useFormatCurrency.js'
import { getPayPeriod } from '../utils/payPeriod.js'
import QuickAddModal from '../components/QuickAddModal.jsx'
import OnboardingChecklist from '../components/OnboardingChecklist.jsx'
import styles from './Dashboard.module.css'

function StickerDisplay({ value, fallback, size = 30 }) {
  const isImage = value && (value.startsWith('data:') || value.startsWith('blob:'))
  if (isImage) {
    return (
      <img
        src={value}
        alt="sticker"
        style={{ width: size, height: size, objectFit: 'contain', borderRadius: '50%' }}
      />
    )
  }
  return <span style={{ fontSize: size * 0.9, lineHeight: 1 }}>{value || fallback}</span>
}

export default function Dashboard() {
  const navigate = useNavigate()
  const { profile, expenses, goals, monthlySalaries, customCategories,
          getMonthlyRecurringTotal, getSalaryForMonth,
          setMonthlySalary, addToGoal, settings, streak, updateStreak } = useStore()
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
  const [hintDismissed, setHintDismissed] = useState(false)
  const [prevBannerText, setPrevBannerText] = useState(null)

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
  const todayStr     = now.toISOString().slice(0, 10)

  useEffect(() => {
    if (currentSalary === 0) return
    const today = new Date()
    const tStr  = today.toISOString().slice(0, 10)
    if ((streak.lastCheckedDate || '') >= tStr) return

    const yest  = new Date(today); yest.setDate(yest.getDate() - 1)
    const yStr  = yest.toISOString().slice(0, 10)
    const ySpent = expenses
      .filter(e => e.date.slice(0, 10) === yStr)
      .reduce((s, e) => s + e.amount, 0)

    const consecutive = streak.lastCheckedDate === yStr
    const underBudget = ySpent <= dailyBudget
    const newCount    = consecutive && underBudget ? streak.count + 1 : 0

    updateStreak({
      count:           newCount,
      longest:         Math.max(newCount, streak.longest || 0),
      lastCheckedDate: tStr,
    })
  }, [currentSalary])

  const statusBanner = useMemo(() => {
    if (currentSalary === 0) return null
    if (spentPercent >= 100)
      return { text: `Budżet przekroczony o ${fmt(Math.abs(remaining))} — czas zacisnąć pasa`, color: '#ff453a', bg: 'rgba(255,69,58,0.15)' }
    if (spentPercent >= 85)
      return { text: `Zostało tylko ${fmt(remaining)} — ostrożnie z wydatkami`, color: '#ff9f0a', bg: 'rgba(255,159,10,0.15)' }
    if (spentPercent >= 70)
      return { text: `Wydałeś ${spentPercent.toFixed(0)}% budżetu — miej oko na wydatki`, color: '#ff9f0a', bg: 'rgba(255,159,10,0.12)' }
    return null
  }, [currentSalary, spentPercent, remaining, fmt])

  // Reset dismiss when a new/different banner appears
  if (statusBanner?.text !== prevBannerText) {
    setPrevBannerText(statusBanner?.text ?? null)
    if (hintDismissed && statusBanner) setHintDismissed(false)
  }

  // Sticker logic
  const budgetRingColor = spentPercent < 70 ? '#30d158' : spentPercent <= 85 ? '#ff9f0a' : '#ff453a'
  const stickerValue =
    spentPercent < 70
      ? (settings?.stickerGood || null)
      : spentPercent <= 85
      ? (settings?.stickerWarn || null)
      : (settings?.stickerBad  || null)
  const stickerFallback = spentPercent < 70 ? '😊' : spentPercent <= 85 ? '😰' : '😢'

  // Expense ring fill
  const expensesRingPct = currentSalary > 0
    ? Math.min(expensesTotal / currentSalary, 1) * 100
    : Math.min(monthExpenses.length * 8, 100)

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

  // Ring helper: guards against 0-value cells in recharts
  const ringData = (filled) => [
    { value: Math.max(filled, 0.5) },
    { value: Math.max(100 - filled, 0.5) },
  ]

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

      {/* Three ring charts */}
      <div className={styles.ringsRow}>

        {/* Ring 1: Budget */}
        <button
          className={styles.ringCard}
          onClick={() => { setSalaryInput(String(currentSalary || '')); setShowSalaryModal(true) }}
        >
          <div className={styles.ringChartWrap}>
            <PieChart width={110} height={110}>
              <Pie
                data={ringData(spentPercent)}
                cx={55} cy={55}
                innerRadius={40} outerRadius={52}
                startAngle={90} endAngle={-270}
                dataKey="value"
                strokeWidth={0}
              >
                <Cell fill={budgetRingColor} />
                <Cell fill="rgba(255,255,255,0.07)" />
              </Pie>
            </PieChart>
            <div className={styles.ringStickerCenter}>
              <StickerDisplay value={stickerValue} fallback={stickerFallback} size={34} />
            </div>
          </div>
          <p className={styles.ringLabel}>Budżet</p>
          {currentSalary > 0 ? (
            <p className={styles.ringSubLabel}>Zostało {fmt(remaining)}</p>
          ) : (
            <p className={styles.ringSubLabelAccent}>Wpisz wypłatę</p>
          )}
        </button>

        {/* Ring 2: Goal */}
        {topGoal ? (
          <div className={styles.ringCard} style={{ cursor: 'default' }}>
            <button
              className={styles.ringGoalAddBtn}
              onClick={() => { setGoalAddInput(''); setShowGoalAdd(true) }}
            >
              + Odkładam
            </button>
            <div
              className={styles.ringChartWrap}
              style={{ cursor: 'pointer' }}
              onClick={() => navigate('/goals')}
            >
              <PieChart width={110} height={110}>
                <Pie
                  data={ringData(topGoalPct)}
                  cx={55} cy={55}
                  innerRadius={40} outerRadius={52}
                  startAngle={90} endAngle={-270}
                  dataKey="value"
                  strokeWidth={0}
                >
                  <Cell fill={topGoal.color} />
                  <Cell fill="rgba(255,255,255,0.07)" />
                </Pie>
              </PieChart>
              <div className={styles.ringStickerCenter}>
                <span style={{ fontSize: 22, lineHeight: 1 }}>{topGoal.icon}</span>
                <span style={{ fontSize: 11, fontWeight: 700, color: topGoal.color, lineHeight: 1.3 }}>
                  {topGoalPct.toFixed(0)}%
                </span>
              </div>
            </div>
            <p className={styles.ringLabel} style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {topGoal.name}
            </p>
            <p className={styles.ringSubLabel}>{fmt(topGoal.currentAmount)} / {fmt(topGoal.targetAmount)}</p>
          </div>
        ) : (
          <button className={styles.ringCard} onClick={() => navigate('/goals')}>
            <div className={styles.ringChartWrap}>
              <PieChart width={110} height={110}>
                <Pie
                  data={[{ value: 100 }]}
                  cx={55} cy={55}
                  innerRadius={40} outerRadius={52}
                  startAngle={90} endAngle={-270}
                  dataKey="value"
                  strokeWidth={0}
                >
                  <Cell fill="rgba(255,255,255,0.07)" />
                </Pie>
              </PieChart>
              <div className={styles.ringStickerCenter}>
                <span style={{ fontSize: 28 }}>🎯</span>
              </div>
            </div>
            <p className={styles.ringLabel}>Cel</p>
            <p className={styles.ringSubLabelAccent}>Dodaj cel</p>
          </button>
        )}

        {/* Ring 3: Expenses */}
        <div className={styles.ringCard} style={{ cursor: 'default' }}>
          <div className={styles.ringChartWrap}>
            <PieChart width={110} height={110}>
              <Pie
                data={ringData(expensesRingPct)}
                cx={55} cy={55}
                innerRadius={40} outerRadius={52}
                startAngle={90} endAngle={-270}
                dataKey="value"
                strokeWidth={0}
              >
                <Cell fill="var(--accent-blue)" />
                <Cell fill="rgba(255,255,255,0.07)" />
              </Pie>
            </PieChart>
            <div className={styles.ringStickerCenter}>
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)', textAlign: 'center', lineHeight: 1.2, maxWidth: 74, overflow: 'hidden', display: 'block', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {fmt(expensesTotal)}
              </span>
            </div>
          </div>
          <p className={styles.ringLabel}>Wydatki</p>
          <p className={styles.ringSubLabel}>{monthExpenses.length} {monthExpenses.length === 1 ? 'transakcja' : 'transakcji'}</p>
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
        <button className={styles.chipSecondary} onClick={() => navigate('/work-hours')}>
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

      {/* iMessage-style advice bubble */}
      {statusBanner && !hintDismissed && (
        <div className={styles.bubbleWrap}>
          <div className={styles.bubbleAvatar}>L</div>
          <div className={styles.bubbleBody}>
            <p className={styles.bubbleSender}>Lucent</p>
            <div className={styles.bubble} style={{ background: statusBanner.bg, color: statusBanner.color }}>
              {statusBanner.text}
            </div>
          </div>
          <button className={styles.bubbleDismiss} onClick={() => setHintDismissed(true)}>×</button>
        </div>
      )}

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
    </div>
  )
}
