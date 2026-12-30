import React, { useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import QuickAddModal from '../QuickAddModal.jsx'
import NavIcon from './navIcons.jsx'
import styles from './Layout.module.css'
import { useTranslation } from '../../hooks/useTranslation.js'

const AC = 'var(--accent-blue)'
const IN = 'var(--tab-inactive)'

const TABS = [
  {
    path: '/',
    labelKey: 'overview',
    icon: (active) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <rect x="3" y="3" width="8" height="8" rx="2" fill={active ? AC : 'none'} stroke={active ? AC : IN} strokeWidth="1.8"/>
        <rect x="13" y="3" width="8" height="8" rx="2" fill={active ? AC : 'none'} stroke={active ? AC : IN} strokeWidth="1.8"/>
        <rect x="3" y="13" width="8" height="8" rx="2" fill={active ? AC : 'none'} stroke={active ? AC : IN} strokeWidth="1.8"/>
        <rect x="13" y="13" width="8" height="8" rx="2" fill={active ? AC : 'none'} stroke={active ? AC : IN} strokeWidth="1.8"/>
      </svg>
    ),
  },
  {
    path: '/expenses',
    labelKey: 'expenses',
    icon: (active) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path d="M20 12V22H4V12" stroke={active ? AC : IN} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M22 7H2V12H22V7Z" stroke={active ? AC : IN} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M12 22V7" stroke={active ? AC : IN} strokeWidth="1.8" strokeLinecap="round"/>
      </svg>
    ),
  },
  {
    path: '/analytics',
    labelKey: 'analytics',
    icon: (active) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" stroke={active ? AC : IN} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    ),
  },
]

// Ekrany z „Więcej”. Na komputerze widać je wprost w panelu bocznym.
const MORE = [
  { path: '/budgets', labelKey: 'budgets' },
  { path: '/recurring', labelKey: 'recurring' },
  { path: '/goals', labelKey: 'goals' },
  { path: '/work-hours', labelKey: 'work' },
].map((tab) => ({ ...tab, icon: (active) => <NavIcon name={tab.labelKey} color={active ? AC : IN} /> }))

const MORE_PATHS = ['/more', '/settings', '/privacy', ...MORE.map((tab) => tab.path)]

export default function Layout({ syncError }) {
  const location = useLocation()
  const navigate = useNavigate()
  const t = useTranslation()

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/'
    return location.pathname.startsWith(path)
  }

  const settingsActive = location.pathname === '/settings'
  const moreActive = MORE_PATHS.includes(location.pathname)
  const [showAdd, setShowAdd] = useState(false)

  const renderTab = (tab) => {
    const active = tab.path === '/more' ? moreActive : isActive(tab.path)
    return (
      <button
        key={tab.path}
        className={styles.tabItem}
        onClick={() => navigate(tab.path)}
        aria-current={active ? 'page' : undefined}
      >
        <div className={styles.tabIcon}>{tab.icon(active)}</div>
        <span className={styles.tabLabel} style={{ color: active ? AC : IN }}>{t.nav[tab.labelKey]}</span>
      </button>
    )
  }

  return (
    <div className={styles.container}>
      {/* Desktop sidebar */}
      <aside className={styles.sidebar}>
        <div className={styles.sidebarLogo}>
          <img src={`${import.meta.env.BASE_URL}logo.png`} alt="Lucent" className={styles.sidebarLogoIcon} />
          <span className={styles.sidebarLogoText}>Lucent</span>
        </div>

        <button className={styles.sidebarAdd} onClick={() => setShowAdd(true)}>
          <NavIcon name="plus" size={18} strokeWidth={2.4} />
          {t.dashboard.addExpense}
        </button>

        <nav className={styles.sidebarNav}>
          {[...TABS, ...MORE].map((tab) => {
            const active = isActive(tab.path)
            return (
              <button
                key={tab.path}
                className={`${styles.sidebarItem} ${active ? styles.sidebarItemActive : ''}`}
                onClick={() => navigate(tab.path)}
              >
                <span className={styles.sidebarItemIcon}>{tab.icon(active)}</span>
                <span className={styles.sidebarItemLabel} style={{ color: active ? AC : IN }}>
                  {t.nav[tab.labelKey]}
                </span>
              </button>
            )
          })}
        </nav>

        <div className={styles.sidebarBottom}>
          <button
            className={`${styles.sidebarItem} ${settingsActive ? styles.sidebarItemActive : ''}`}
            onClick={() => navigate('/settings')}
          >
            <span className={styles.sidebarItemIcon}><NavIcon name="settings" color={settingsActive ? AC : IN} /></span>
            <span className={styles.sidebarItemLabel} style={{ color: settingsActive ? AC : IN }}>
              {t.nav.settings}
            </span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className={styles.content}>
        {syncError && (
          <div className={styles.syncErrorBanner}>
            <span>⚠️</span>
            <span>{t.syncError}</span>
          </div>
        )}
        <div key={location.pathname} className="animate-fadeIn">
          <Outlet />
        </div>
      </div>

      {/* Mobile tab bar */}
      <nav className={styles.tabBar}>
        {TABS.slice(0, 2).map(renderTab)}
        <button className={styles.addButton} onClick={() => setShowAdd(true)} aria-label={t.dashboard.addExpense}>
          <NavIcon name="plus" size={26} strokeWidth={2.4} />
        </button>
        {TABS.slice(2).map(renderTab)}
        {renderTab({
          path: '/more',
          labelKey: 'more',
          icon: (active) => <NavIcon name="more" color={active ? AC : IN} strokeWidth={2.4} />,
        })}
      </nav>

      {showAdd && <QuickAddModal onClose={() => setShowAdd(false)} />}
    </div>
  )
}
