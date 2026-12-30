import React from 'react'
import { useNavigate } from 'react-router-dom'
import useStore from '../store/useStore.js'
import NavIcon from '../components/layout/navIcons.jsx'
import { useFormatCurrency } from '../hooks/useFormatCurrency.js'
import { useTranslation } from '../hooks/useTranslation.js'
import styles from './More.module.css'

export default function More() {
  const navigate = useNavigate()
  const t = useTranslation()
  const fmt = useFormatCurrency()
  const { goals, categoryBudgets, recurring, workEntries, getMonthlyRecurringTotal } = useStore()

  const now = new Date()
  const monthHours = (workEntries || [])
    .filter((e) => { const d = new Date(e.date); return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() })
    .reduce((sum, e) => sum + (Number(e.hours) || 0), 0)
  const budgetCount = Object.keys(categoryBudgets || {}).length

  const sections = [
    {
      title: t.more.planning,
      items: [
        { path: '/budgets', icon: 'budgets', color: '#0a84ff', label: t.nav.budgets, hint: t.more.budgetsHint, value: budgetCount || null },
        { path: '/recurring', icon: 'recurring', color: '#ff9f0a', label: t.nav.recurring, hint: t.more.recurringHint, value: recurring.length ? fmt(getMonthlyRecurringTotal()) : null },
        { path: '/goals', icon: 'goals', color: '#30d158', label: t.nav.goals, hint: t.more.goalsHint, value: goals.length || null },
      ],
    },
    {
      title: t.more.tools,
      items: [
        { path: '/work-hours', icon: 'work', color: '#bf5af2', label: t.nav.work, hint: t.more.workHint, value: monthHours ? `${monthHours} h` : null },
        { path: '/history', icon: 'history', color: '#5ac8fa', label: t.nav.history, hint: t.more.historyHint },
        { path: '/import', icon: 'import', color: '#5e5ce6', label: t.nav.import, hint: t.more.importHint },
      ],
    },
    {
      items: [
        { path: '/settings', icon: 'settings', color: '#8e8e93', label: t.nav.settings, hint: t.more.settingsHint },
      ],
    },
  ]

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t.nav.more}</h1>
      {sections.map((section, i) => (
        <section key={i} className={styles.section}>
          {section.title && <h2 className={styles.sectionTitle}>{section.title}</h2>}
          <div className={styles.group}>
            {section.items.map((item) => (
              <button key={item.path} className={styles.row} onClick={() => navigate(item.path)}>
                <span className={styles.icon} style={{ color: item.color, background: `${item.color}22` }}>
                  <NavIcon name={item.icon} size={20} />
                </span>
                <span className={styles.text}>
                  <span className={styles.label}>{item.label}</span>
                  <span className={styles.hint}>{item.hint}</span>
                </span>
                {item.value && <span className={styles.value}>{item.value}</span>}
                <svg className={styles.chevron} width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M9 18l6-6-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
