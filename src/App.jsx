import React, { useEffect, useRef, useState, lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import useStore from './store/useStore.js'
import { supabase, isSupabaseConfigured } from './services/supabase.js'
import { syncNow } from './services/supabaseSync.js'
import { applyNativeTheme } from './services/native.js'
import { SYNC_KEYS } from './services/syncMerge.js'
import Layout from './components/layout/Layout.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'

const Setup           = lazy(() => import('./pages/Setup.jsx'))
const Dashboard       = lazy(() => import('./pages/Dashboard.jsx'))
const Expenses        = lazy(() => import('./pages/Expenses.jsx'))
const Recurring       = lazy(() => import('./pages/Recurring.jsx'))
const Analytics       = lazy(() => import('./pages/Analytics.jsx'))
const AddExpense      = lazy(() => import('./pages/AddExpense.jsx'))
const Goals           = lazy(() => import('./pages/Goals.jsx'))
const Settings        = lazy(() => import('./pages/Settings.jsx'))
const Privacy         = lazy(() => import('./pages/Privacy.jsx'))
const Import          = lazy(() => import('./pages/Import.jsx'))
const StatementAnalysis = lazy(() => import('./pages/StatementAnalysis.jsx'))
const MonthlyHistory  = lazy(() => import('./pages/MonthlyHistory.jsx'))
const Budgets         = lazy(() => import('./pages/Budgets.jsx'))
const More            = lazy(() => import('./pages/More.jsx'))
const WorkHours       = lazy(() => import('./pages/WorkHours.jsx'))

function PageLoader() {
  return (
    <div style={{
      flex: 1,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'var(--bg-primary)',
      minHeight: '100%',
    }}>
      <div style={{
        width: 28,
        height: 28,
        border: '2.5px solid var(--separator)',
        borderTopColor: 'var(--accent-blue)',
        borderRadius: '50%',
        animation: 'spin 0.7s linear infinite',
      }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}

export default function App() {
  const { profile, settings, setUser, setSyncing } = useStore()
  const syncTimerRef = useRef(null)
  const [syncError, setSyncError] = useState(false)

  // Apply theme + accent to DOM
  useEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-theme', settings?.theme || 'dark')
    root.style.setProperty('--accent-blue', settings?.accent || '#0a84ff')
    applyNativeTheme(settings?.theme || 'dark')
  }, [settings?.theme, settings?.accent])

  // Supabase auth listener + sync
  useEffect(() => {
    if (!isSupabaseConfigured) return

    let retryTimer = null

    const runSync = async (attempt = 0) => {
      const uid = useStore.getState().user?.uid
      if (!uid) return
      clearTimeout(retryTimer)
      setSyncing(true)
      try {
        await syncNow(uid)
        setSyncError(false)
      } catch (e) {
        if (import.meta.env.DEV) console.error('Sync error:', e)
        if (attempt < 3) retryTimer = setTimeout(() => runSync(attempt + 1), 2000 * 2 ** attempt)
        else setSyncError(true)
      }
      setSyncing(false)
    }

    const handleSession = (session) => {
      // Brak sesji nie kasuje danych: robi to tylko świadome wylogowanie w Ustawieniach
      if (!session?.user) {
        clearTimeout(syncTimerRef.current)
        clearTimeout(retryTimer)
        if (useStore.getState().user) setUser(null)
        setSyncError(false)
        return
      }

      const su = session.user
      const { syncOwner, user: prevUser } = useStore.getState()
      const previousUid = syncOwner || prevUser?.uid
      if (previousUid && previousUid !== su.id) useStore.getState().resetStore()

      setUser({
        uid:         su.id,
        email:       su.email,
        displayName: su.user_metadata?.full_name || su.user_metadata?.name || su.email?.split('@')[0],
        photoURL:    su.user_metadata?.avatar_url || su.user_metadata?.picture,
      })
      runSync()
    }

    // Zgłasza też INITIAL_SESSION, więc osobne getSession() nie jest potrzebne.
    // setTimeout: wywołania supabase wprost w tym callbacku mogą się zakleszczyć.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') useStore.getState().setRecoveryMode(true)
      if (event === 'TOKEN_REFRESHED') return
      setTimeout(() => handleSession(session), 0)
    })

    // Zmiany w danych trafiają do chmury po 5 s spokoju
    const unsubStore = useStore.subscribe((state, prev) => {
      if (!state.user || !prev.user) return
      if (!SYNC_KEYS.some((key) => state[key] !== prev[key])) return
      clearTimeout(syncTimerRef.current)
      syncTimerRef.current = setTimeout(() => runSync(), 5000)
    })

    const onOnline = () => runSync()
    window.addEventListener('online', onOnline)

    return () => {
      subscription.unsubscribe()
      unsubStore()
      clearTimeout(syncTimerRef.current)
      clearTimeout(retryTimer)
      window.removeEventListener('online', onOnline)
    }
  }, [])

  // Web działa pod /Lucent (GitHub Pages), a aplikacja natywna pod adresem głównym
  const isWebBuild = import.meta.env.PROD && import.meta.env.VITE_CAPACITOR !== 'true'
  const basename = isWebBuild ? '/Lucent' : '/'

  const page = (Component) => (
    <Suspense fallback={<PageLoader />}><Component /></Suspense>
  )

  return (
    <ErrorBoundary>
      <BrowserRouter basename={basename}>
        <Routes>
          {!profile?.setupDone ? (
            <>
              <Route path="/setup" element={page(Setup)} />
              <Route path="*" element={<Navigate to="/setup" replace />} />
            </>
          ) : (
            <Route element={<Layout syncError={syncError} />}>
              <Route path="/"                  element={page(Dashboard)} />
              <Route path="/expenses"          element={page(Expenses)} />
              <Route path="/add-expense"       element={page(AddExpense)} />
              <Route path="/recurring"         element={page(Recurring)} />
              <Route path="/analytics"         element={page(Analytics)} />
              <Route path="/goals"             element={page(Goals)} />
              <Route path="/budgets"           element={page(Budgets)} />
              <Route path="/more"              element={page(More)} />
              <Route path="/settings"          element={page(Settings)} />
              <Route path="/privacy"           element={page(Privacy)} />
              <Route path="/import"            element={page(Import)} />
              <Route path="/statement-analysis" element={page(StatementAnalysis)} />
              <Route path="/history"           element={page(MonthlyHistory)} />
              <Route path="/work-hours"        element={page(WorkHours)} />
              <Route path="*"                  element={<Navigate to="/" replace />} />
            </Route>
          )}
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
