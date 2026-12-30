import React, { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useGoBack } from '../hooks/useGoBack.js'
import useStore from '../store/useStore.js'
import { CATEGORIES, CURRENCIES } from '../utils/constants.js'
import { version } from '../../package.json'
import { useFormatCurrency } from '../hooks/useFormatCurrency.js'
import { supabase, isSupabaseConfigured } from '../services/supabase.js'
import { exportBackup, importBackup } from '../services/backup.js'
import { syncNow, hasUnsyncedChanges, deleteAccount } from '../services/supabaseSync.js'
import { useTranslation } from '../hooks/useTranslation.js'
import { isNative, requestNotificationPermission, scheduleDailyReminder, cancelDailyReminder } from '../services/notifications.js'
import styles from './Settings.module.css'

const SUPABASE_ERRORS = {
  'Invalid login credentials':                  'Nieprawidłowy email lub hasło',
  'User already registered':                     'Ten email jest już zarejestrowany',
  'Password should be at least 6 characters':    'Hasło musi mieć minimum 6 znaków',
  'Email not confirmed':                          'Potwierdź swój email przed logowaniem',
  'Signup is disabled':                           'Rejestracja jest tymczasowo wyłączona',
}
const mapAuthError = (e) => SUPABASE_ERRORS[e?.message] || e?.message || 'Wystąpił błąd. Spróbuj ponownie.'

const CAT_ICONS = ['🏷️', '🐾', '🎁', '🎮', '💇', '🧴', '🧹', '🍕', '☕', '🎨', '🏊', '🚴', '🌿', '🧸', '👗', '💄', '🔧', '🎵', '⚽', '🐟']
const CAT_COLORS = ['#0a84ff', '#30d158', '#ff9f0a', '#ff453a', '#bf5af2', '#5ac8fa', '#ff6b35', '#ffd60a', '#64d2ff', '#98989e']

const ACCENT_COLORS = [
  { key: 'blue', value: '#0a84ff' },
  { key: 'green', value: '#30d158' },
  { key: 'purple', value: '#bf5af2' },
  { key: 'orange', value: '#ff9f0a' },
  { key: 'pink', value: '#ff375f' },
  { key: 'teal', value: '#5ac8fa' },
  { key: 'indigo', value: '#5e5ce6' },
  { key: 'mint', value: '#34c759' },
]

const TAX_PRESETS = [
  {
    id: 'pl_uop', label: '🇵🇱 UoP', note: 'Umowa o pracę (orientacyjnie)',
    deductions: [
      { name: 'ZUS emerytalne', type: 'percent', value: 9.76 },
      { name: 'ZUS rentowe',    type: 'percent', value: 1.5  },
      { name: 'ZUS chorobowe',  type: 'percent', value: 2.45 },
      { name: 'Składka zdrowotna', type: 'percent', value: 7.77 },
      { name: 'Podatek PIT',    type: 'percent', value: 12   },
    ],
  },
  {
    id: 'pl_b2b', label: '🇵🇱 B2B', note: 'Podatek liniowy (orientacyjnie)',
    deductions: [
      { name: 'Podatek liniowy 19%',  type: 'percent', value: 19  },
      { name: 'Składka zdrowotna NFZ', type: 'percent', value: 4.9 },
      { name: 'ZUS społeczne',         type: 'percent', value: 5   },
    ],
  },
  {
    id: 'de', label: '🇩🇪 DE', note: 'Deutschland (orientacyjnie)',
    deductions: [
      { name: 'Lohnsteuer',             type: 'percent', value: 14  },
      { name: 'Rentenversicherung',     type: 'percent', value: 9.3 },
      { name: 'Krankenversicherung',    type: 'percent', value: 7.3 },
      { name: 'Pflegeversicherung',     type: 'percent', value: 1.5 },
      { name: 'Arbeitslosenversicherung', type: 'percent', value: 1.2 },
    ],
  },
  {
    id: 'uk', label: '🇬🇧 UK', note: 'United Kingdom (orientacyjnie)',
    deductions: [
      { name: 'Income Tax',       type: 'percent', value: 20 },
      { name: 'National Insurance', type: 'percent', value: 8 },
    ],
  },
  {
    id: 'us', label: '🇺🇸 US', note: 'United States (orientacyjnie)',
    deductions: [
      { name: 'Federal Income Tax', type: 'percent', value: 22   },
      { name: 'Social Security',    type: 'percent', value: 6.2  },
      { name: 'Medicare',           type: 'percent', value: 1.45 },
    ],
  },
  {
    id: 'custom', label: '✏️ Własny', note: 'Zdefiniuj samodzielnie',
    deductions: [],
  },
]

export default function Settings() {
  const goBack = useGoBack('/')
  const t = useTranslation()
  const { settings, setSettings, profile, setProfile, taxProfile, setTaxProfile, user, syncing, customCategories, addCustomCategory, deleteCustomCategory, clearExpenses, resetStore, recoveryMode, setRecoveryMode } = useStore()

  const theme = settings?.theme || 'dark'
  const accent = settings?.accent || '#0a84ff'
  const language = settings?.language || 'pl'
  const currency = settings?.currency || 'PLN'
  const currencySymbol = CURRENCIES.find((c) => c.code === currency)?.symbol || 'zł'
  const formatAmount = useFormatCurrency()

  const dailyReminder = settings?.dailyReminder ?? false
  const reminderTime = settings?.reminderTime || '21:00'
  const payMode = settings?.payMode || 'salary'
  const invoiceDay = settings?.invoiceDay ?? 30
  const paymentMonthOffset = settings?.paymentMonthOffset ?? 1

  const handleReminderToggle = async () => {
    if (!dailyReminder) {
      const granted = await requestNotificationPermission()
      if (!granted) return
      setSettings({ dailyReminder: true })
      scheduleDailyReminder(reminderTime, language)
    } else {
      setSettings({ dailyReminder: false })
      cancelDailyReminder()
    }
  }

  const handleReminderTimeChange = (e) => {
    const time = e.target.value
    setSettings({ reminderTime: time })
    if (dailyReminder) scheduleDailyReminder(time, language)
  }

  // === Kalkulator brutto/netto ===
  const [taxGross, setTaxGross] = useState(() =>
    taxProfile?.gross ? String(taxProfile.gross) : ''
  )
  const [taxDeductions, setTaxDeductions] = useState(() =>
    (taxProfile?.deductions || []).map((d, i) => ({ ...d, id: d.id || String(i) }))
  )
  const [activePreset, setActivePreset] = useState(null)
  const [taxApplied, setTaxApplied] = useState(false)

  const grossNum = parseFloat(taxGross) || 0
  const taxTotalDeducted = taxDeductions.reduce((sum, d) => {
    const val = parseFloat(d.value) || 0
    return sum + (d.type === 'percent' ? grossNum * val / 100 : val)
  }, 0)
  const taxNet = Math.max(0, grossNum - taxTotalDeducted)
  const taxDeductionPct = grossNum > 0 ? (taxTotalDeducted / grossNum) * 100 : 0

  const applyTaxPreset = (preset) => {
    setActivePreset(preset.id)
    setTaxDeductions(preset.deductions.map((d, i) => ({ ...d, id: `p_${i}` })))
  }

  const addTaxDeduction = () => {
    setTaxDeductions(prev => [
      ...prev,
      { id: Date.now().toString(), name: '', type: 'percent', value: '' },
    ])
  }

  const updateTaxDeduction = (id, field, value) => {
    setTaxDeductions(prev => prev.map(d => d.id === id ? { ...d, [field]: value } : d))
  }

  const removeTaxDeduction = (id) => {
    setTaxDeductions(prev => prev.filter(d => d.id !== id))
  }

  const applyTaxToSalary = () => {
    if (taxNet <= 0) return
    setTaxProfile({
      gross: grossNum,
      deductions: taxDeductions,
    })
    setProfile({ salary: Math.round(taxNet) })
    setTaxApplied(true)
    setTimeout(() => setTaxApplied(false), 2500)
  }

  const geminiKey = settings?.geminiApiKey || ''
  const [geminiInput, setGeminiInput] = useState(geminiKey)
  const [geminiSaved, setGeminiSaved] = useState(false)
  const [showGeminiKey, setShowGeminiKey] = useState(false)

  const saveGeminiKey = () => {
    setSettings({ geminiApiKey: geminiInput.trim() })
    setGeminiSaved(true)
    setTimeout(() => setGeminiSaved(false), 2000)
  }

  const [confirmClear, setConfirmClear] = useState(null) // 'expenses' | 'all'

  const [showAddCat, setShowAddCat] = useState(false)
  const [newCatName, setNewCatName] = useState('')
  const [newCatIcon, setNewCatIcon] = useState('🏷️')
  const [newCatColor, setNewCatColor] = useState('#0a84ff')
  const [catError, setCatError] = useState('')

  const handleAddCategory = () => {
    const name = newCatName.trim()
    if (!name) { setCatError(t.settings.categoryErrorEmpty); return }
    if ([...CATEGORIES, ...customCategories].some((c) => c.label.toLowerCase() === name.toLowerCase())) {
      setCatError(t.settings.categoryErrorDuplicate)
      return
    }
    addCustomCategory({ label: name, icon: newCatIcon, color: newCatColor })
    setNewCatName(''); setNewCatIcon('🏷️'); setNewCatColor('#0a84ff'); setCatError(''); setShowAddCat(false)
  }

  // Logowanie Google w aplikacji Android wymaga deep linku, na razie działa tylko w wersji web
  const googleAvailable = !isNative()
  const [authTab, setAuthTab] = useState(googleAvailable ? 'google' : 'email')
  const [authAction, setAuthAction] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [authError, setAuthError] = useState('')
  const [authLoading, setAuthLoading] = useState(false)
  const [resetSent, setResetSent] = useState(false)

  const [recoveryDone, setRecoveryDone] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [newPasswordConfirm, setNewPasswordConfirm] = useState('')
  const [recoveryError, setRecoveryError] = useState('')
  const [recoveryLoading, setRecoveryLoading] = useState(false)

  const clearForm = () => {
    setEmail('')
    setPassword('')
    setConfirm('')
    setAuthError('')
    setResetSent(false)
  }

  const handleGoogleLogin = async () => {
    if (!supabase) return
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + window.location.pathname },
    })
  }

  const handleEmailAuth = async () => {
    setAuthError('')
    if (!email.trim() || !password) {
      setAuthError(t.settings.authFormErrors.emptyFields)
      return
    }
    if (authAction === 'register') {
      if (password.length < 6) {
        setAuthError(t.settings.authFormErrors.passwordTooShort)
        return
      }
      if (password !== confirm) {
        setAuthError(t.settings.authFormErrors.passwordMismatch)
        return
      }
    }
    setAuthLoading(true)
    try {
      if (authAction === 'register') {
        const { error } = await supabase.auth.signUp({ email: email.trim(), password })
        if (error) throw error
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
      }
    } catch (e) {
      setAuthError(mapAuthError(e))
    }
    setAuthLoading(false)
  }

  const handlePasswordReset = async () => {
    if (!email.trim()) {
      setAuthError(t.settings.authFormErrors.emptyFields)
      return
    }
    setAuthLoading(true)
    try {
      // Z aplikacji link z maila otwiera się w przeglądarce, więc prowadzi do wersji web
      const base = isNative()
        ? 'https://crasheroo.github.io/Lucent'
        : `${window.location.origin}${import.meta.env.PROD ? '/Lucent' : ''}`
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${base}/settings`,
      })
      if (error) throw error
      setResetSent(true)
      setAuthError('')
    } catch (e) {
      setAuthError(mapAuthError(e))
    }
    setAuthLoading(false)
  }

  const handleUpdatePassword = async () => {
    setRecoveryError('')
    if (newPassword.length < 6) {
      setRecoveryError(t.settings.authFormErrors.passwordTooShort)
      return
    }
    if (newPassword !== newPasswordConfirm) {
      setRecoveryError(t.settings.authFormErrors.passwordMismatch)
      return
    }
    setRecoveryLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) throw error
      setRecoveryMode(false)
      setRecoveryDone(true)
      setNewPassword('')
      setNewPasswordConfirm('')
    } catch (e) {
      setRecoveryError(mapAuthError(e))
    }
    setRecoveryLoading(false)
  }

  const [signingOut, setSigningOut] = useState(false)
  const [confirmSignOut, setConfirmSignOut] = useState(false)

  // Najpierw wysyła zmiany do chmury, dopiero potem czyści telefon
  const handleSignOut = async (force = false) => {
    if (!force) {
      setSigningOut(true)
      try { await syncNow(user.uid) } catch { /* sprawdzane niżej */ }
      setSigningOut(false)
      if (hasUnsyncedChanges()) { setConfirmSignOut(true); return }
    }
    // scope: 'local' działa także bez internetu
    if (supabase) await supabase.auth.signOut({ scope: 'local' })
    setConfirmSignOut(false)
    resetStore()
  }

  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const handleDeleteAccount = async () => {
    setDeleting(true)
    setDeleteError('')
    try {
      await deleteAccount()
      resetStore()
    } catch {
      setDeleteError('Nie udało się usunąć konta. Sprawdź połączenie i spróbuj ponownie.')
    }
    setDeleting(false)
  }

  const backupInputRef = useRef(null)
  const [backupMsg, setBackupMsg] = useState('')
  const handleExport = async () => {
    setBackupMsg('')
    try { await exportBackup() } catch { setBackupMsg('Nie udało się utworzyć kopii.') }
  }
  const handleImportBackup = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const added = await importBackup(file)
      setBackupMsg(`Kopia wczytana. Nowe wydatki: ${added}.`)
    } catch (err) { setBackupMsg(err.message) }
  }

  const handleResetAll = async () => {
    if (user && supabase) await supabase.auth.signOut({ scope: 'local' })
    resetStore()
    setConfirmClear(null)
  }

  return (
    <div className={styles.page}>
      {recoveryMode && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 1000, padding: 24,
        }}>
          <div style={{
            background: 'var(--bg-secondary)', borderRadius: 16,
            padding: 24, width: '100%', maxWidth: 360,
            display: 'flex', flexDirection: 'column', gap: 12,
          }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: 'var(--text-primary)' }}>
              Ustaw nowe hasło
            </h2>
            <input
              className={styles.authInput}
              type="password"
              placeholder={t.settings.passwordPlaceholder}
              value={newPassword}
              onChange={(e) => { setNewPassword(e.target.value); setRecoveryError('') }}
              autoComplete="new-password"
            />
            <input
              className={styles.authInput}
              type="password"
              placeholder={t.settings.confirmPasswordPlaceholder}
              value={newPasswordConfirm}
              onChange={(e) => { setNewPasswordConfirm(e.target.value); setRecoveryError('') }}
              autoComplete="new-password"
              onKeyDown={(e) => e.key === 'Enter' && handleUpdatePassword()}
            />
            {recoveryError && <p className={styles.authError}>{recoveryError}</p>}
            <button
              className={styles.authSubmitBtn}
              onClick={handleUpdatePassword}
              disabled={recoveryLoading}
            >
              {recoveryLoading ? t.common.loading : 'Zapisz nowe hasło'}
            </button>
          </div>
        </div>
      )}
      <div className={styles.header}>
        <button className={styles.backBtn} onClick={goBack}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M19 12H5M5 12l7 7M5 12l7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
        <h1 className={styles.title}>{t.settings.title}</h1>
        <div style={{ width: 36 }} />
      </div>

      {/* Synchronizacja */}
      <div className={styles.section}>
        <p className={styles.sectionLabel}>{t.settings.accountSection}</p>
        <div className={styles.group}>
          {!isSupabaseConfigured ? (
            <div className={styles.row}>
              <p className={styles.rowValue} style={{ color: 'var(--text-tertiary)', fontSize: 13 }}>
                {t.settings.firebaseNotConfigured}
              </p>
            </div>
          ) : user ? (
            <>
              <div className={styles.row}>
                {user.photoURL && (
                  <img src={user.photoURL} alt="" className={styles.avatar} referrerPolicy="no-referrer" />
                )}
                <div className={styles.rowLeft}>
                  <p className={styles.rowTitle}>{user.displayName || user.email}</p>
                  <p className={styles.rowSub}>{user.email}</p>
                </div>
                {syncing && <span className={styles.syncDot} title="Synchronizowanie..." />}
              </div>
              {recoveryDone && (
                <p className={styles.authSuccess} style={{ padding: '0 16px' }}>
                  Hasło zostało zmienione
                </p>
              )}
              <div className={styles.rowSeparator} />
              {confirmSignOut ? (
                <div className={styles.confirmBox}>
                  <p className={styles.confirmText}>{t.settings.signOutUnsynced}</p>
                  <div className={styles.confirmActions}>
                    <button className={styles.confirmYes} onClick={() => handleSignOut(true)}>{t.settings.signOutAnyway}</button>
                    <button className={styles.confirmNo} onClick={() => setConfirmSignOut(false)}>{t.common.cancel}</button>
                  </div>
                </div>
              ) : (
                <button className={styles.signOutBtn} onClick={() => handleSignOut()} disabled={signingOut}>
                  {signingOut ? t.common.loading : t.settings.signOut}
                </button>
              )}
              <div className={styles.rowSeparator} />
              {confirmDelete ? (
                <div className={styles.confirmBox}>
                  <p className={styles.confirmText}>Usunąć konto {user.email}? Znikną na stałe konto, wszystkie dane w chmurze i dane na tym urządzeniu.</p>
                  {deleteError && <p className={styles.authError}>{deleteError}</p>}
                  <div className={styles.confirmActions}>
                    <button className={styles.confirmYes} onClick={handleDeleteAccount} disabled={deleting}>{deleting ? t.common.loading : 'Usuń na zawsze'}</button>
                    <button className={styles.confirmNo} onClick={() => setConfirmDelete(false)} disabled={deleting}>{t.common.cancel}</button>
                  </div>
                </div>
              ) : (
                <button className={styles.signOutBtn} onClick={() => setConfirmDelete(true)}>Usuń konto</button>
              )}
            </>
          ) : (
            <>
              {googleAvailable && <div className={styles.authTabs}>
                <button
                  className={`${styles.authTab} ${authTab === 'google' ? styles.authTabActive : ''}`}
                  onClick={() => { setAuthTab('google'); clearForm() }}
                >
                  {t.settings.authTabGoogle}
                </button>
                <button
                  className={`${styles.authTab} ${authTab === 'email' ? styles.authTabActive : ''}`}
                  onClick={() => { setAuthTab('email'); clearForm() }}
                >
                  {t.settings.authTabEmail}
                </button>
              </div>}

              {authTab === 'google' ? (
                <button className={styles.googleBtn} onClick={handleGoogleLogin}>
                  <svg width="18" height="18" viewBox="0 0 24 24">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                  </svg>
                  {t.settings.loginBtn} (Google)
                </button>
              ) : (
                <div className={styles.emailForm}>
                  <div className={styles.actionToggle}>
                    <button
                      className={`${styles.actionBtn} ${authAction === 'login' ? styles.actionBtnActive : ''}`}
                      onClick={() => { setAuthAction('login'); setAuthError(''); setResetSent(false) }}
                    >
                      {t.settings.loginBtn}
                    </button>
                    <button
                      className={`${styles.actionBtn} ${authAction === 'register' ? styles.actionBtnActive : ''}`}
                      onClick={() => { setAuthAction('register'); setAuthError(''); setResetSent(false) }}
                    >
                      {t.settings.registerBtn}
                    </button>
                  </div>

                  <input
                    className={styles.authInput}
                    type="email"
                    placeholder={t.settings.emailPlaceholder}
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); setAuthError('') }}
                    autoComplete="email"
                  />
                  <input
                    className={styles.authInput}
                    type="password"
                    placeholder={t.settings.passwordPlaceholder}
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setAuthError('') }}
                    autoComplete={authAction === 'register' ? 'new-password' : 'current-password'}
                    onKeyDown={(e) => e.key === 'Enter' && !confirm && handleEmailAuth()}
                  />
                  {authAction === 'register' && (
                    <input
                      className={styles.authInput}
                      type="password"
                      placeholder={t.settings.confirmPasswordPlaceholder}
                      value={confirm}
                      onChange={(e) => { setConfirm(e.target.value); setAuthError('') }}
                      autoComplete="new-password"
                      onKeyDown={(e) => e.key === 'Enter' && handleEmailAuth()}
                    />
                  )}

                  {authError && <p className={styles.authError}>{authError}</p>}
                  {resetSent && <p className={styles.authSuccess}>{t.settings.resetSent(email)}</p>}

                  <button
                    className={styles.authSubmitBtn}
                    onClick={handleEmailAuth}
                    disabled={authLoading}
                  >
                    {authLoading ? t.common.loading : authAction === 'register' ? t.settings.registerBtn : t.settings.loginBtn}
                  </button>

                  {authAction === 'login' && (
                    <button className={styles.forgotBtn} onClick={handlePasswordReset} disabled={authLoading}>
                      {t.settings.forgotPassword}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
        {isSupabaseConfigured && !user && (
          <p className={styles.sectionNote}>{t.settings.syncNote}</p>
        )}
      </div>

      {/* Motyw */}
      <div className={styles.section}>
        <p className={styles.sectionLabel}>{t.settings.appearance}</p>
        <div className={styles.group}>
          <div className={styles.row}>
            <div className={styles.rowLeft}>
              <p className={styles.rowTitle}>{t.settings.theme}</p>
            </div>
            <div className={styles.themeToggle}>
              <button
                className={`${styles.themeBtn} ${theme === 'dark' ? styles.themeBtnActive : ''}`}
                onClick={() => setSettings({ theme: 'dark' })}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill={theme === 'dark' ? 'currentColor' : 'none'}/>
                </svg>
                {t.settings.dark}
              </button>
              <button
                className={`${styles.themeBtn} ${theme === 'light' ? styles.themeBtnActive : ''}`}
                onClick={() => setSettings({ theme: 'light' })}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="2.2" fill={theme === 'light' ? 'currentColor' : 'none'}/>
                  <line x1="12" y1="2" x2="12" y2="5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  <line x1="12" y1="19" x2="12" y2="22" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  <line x1="4.22" y1="4.22" x2="6.34" y2="6.34" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  <line x1="17.66" y1="17.66" x2="19.78" y2="19.78" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  <line x1="2" y1="12" x2="5" y2="12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  <line x1="19" y1="12" x2="22" y2="12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  <line x1="4.22" y1="19.78" x2="6.34" y2="17.66" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  <line x1="17.66" y1="6.34" x2="19.78" y2="4.22" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                </svg>
                {t.settings.light}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Kolor akcentu */}
      <div className={styles.section}>
        <p className={styles.sectionLabel}>{t.settings.accentColor}</p>
        <div className={styles.group}>
          <div className={styles.accentGrid}>
            {ACCENT_COLORS.map((c) => (
              <button
                key={c.value}
                className={styles.accentItem}
                onClick={() => setSettings({ accent: c.value })}
                aria-label={t.accentColors[c.key]}
              >
                <div
                  className={`${styles.accentSwatch} ${accent === c.value ? styles.accentSwatchActive : ''}`}
                  style={{ background: c.value }}
                >
                  {accent === c.value && (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                      <polyline points="20 6 9 17 4 12" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  )}
                </div>
                <span className={styles.accentLabel}>{t.accentColors[c.key]}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Język: część ekranów jest tylko po polsku, więc w sklepach na razie bez wyboru */}
      {!isNative() && <div className={styles.section}>
        <p className={styles.sectionLabel}>{t.settings.languageSection}</p>
        <div className={styles.group}>
          <div className={styles.row}>
            <div className={styles.rowLeft}>
              <p className={styles.rowTitle}>🌐 {t.settings.languageSection}</p>
            </div>
            <div className={styles.themeToggle}>
              <button
                className={`${styles.themeBtn} ${language === 'pl' ? styles.themeBtnActive : ''}`}
                onClick={() => setSettings({ language: 'pl' })}
              >
                PL
              </button>
              <button
                className={`${styles.themeBtn} ${language === 'en' ? styles.themeBtnActive : ''}`}
                onClick={() => setSettings({ language: 'en' })}
              >
                EN
              </button>
            </div>
          </div>
        </div>
      </div>}

      {/* Waluta */}
      <div className={styles.section}>
        <p className={styles.sectionLabel}>{t.settings.currencySection}</p>
        <div className={styles.group}>
          <div className={styles.currencyGrid}>
            {CURRENCIES.map((c) => (
              <button
                key={c.code}
                className={`${styles.currencyBtn} ${currency === c.code ? styles.currencyBtnActive : ''}`}
                style={currency === c.code ? { borderColor: accent, background: accent + '22', color: accent } : {}}
                onClick={() => setSettings({ currency: c.code })}
              >
                <span className={styles.currencyCode}>{c.code}</span>
                <span className={styles.currencySymbol}>{c.symbol}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Powiadomienia — tylko natywna app */}
      {isNative() && (
        <div className={styles.section}>
          <p className={styles.sectionLabel}>Powiadomienia</p>
          <div className={styles.group}>
            <div className={styles.row}>
              <div className={styles.rowLeft}>
                <p className={styles.rowTitle}>Codzienne przypomnienie</p>
                <p className={styles.rowSub}>
                  {dailyReminder ? `Codziennie o ${reminderTime}` : 'Wyłączone'}
                </p>
              </div>
              <button
                className={`${styles.switchTrack} ${dailyReminder ? styles.switchOn : ''}`}
                onClick={handleReminderToggle}
                role="switch"
                aria-checked={dailyReminder}
              >
                <span className={styles.switchThumb} />
              </button>
            </div>
            {dailyReminder && (
              <>
                <div className={styles.rowSeparator} />
                <div className={styles.row}>
                  <p className={styles.rowTitle}>Godzina</p>
                  <input
                    type="time"
                    className={styles.timeInput}
                    value={reminderTime}
                    onChange={handleReminderTimeChange}
                  />
                </div>
              </>
            )}
          </div>
          <p className={styles.sectionNote}>
            Przypomina o zapisaniu wydatków. Może przyjść kilka minut później.
          </p>
        </div>
      )}

      {/* Własne kategorie */}
      <div className={styles.section}>
        <p className={styles.sectionLabel}>{t.settings.customCategories}</p>
        <div className={styles.group}>
          {customCategories.length === 0 && !showAddCat && (
            <div className={styles.row}>
              <p className={styles.rowValue} style={{ color: 'var(--text-tertiary)', fontSize: 13 }}>
                {t.settings.noCustomCategories}
              </p>
            </div>
          )}
          {customCategories.map((cat, i) => (
            <React.Fragment key={cat.id}>
              {i > 0 && <div className={styles.rowSeparator} />}
              <div className={styles.row}>
                <div className={styles.catIconBadge} style={{ background: cat.color + '22' }}>
                  <span>{cat.icon}</span>
                </div>
                <div className={styles.rowLeft}>
                  <p className={styles.rowTitle}>{cat.label}</p>
                </div>
                <button className={styles.catDeleteBtn} onClick={() => deleteCustomCategory(cat.id)}>✕</button>
              </div>
            </React.Fragment>
          ))}

          {showAddCat && (
            <div className={styles.addCatForm}>
              <div className={styles.catIconPicker}>
                {CAT_ICONS.map((ic) => (
                  <button
                    key={ic}
                    className={`${styles.catIconBtn} ${newCatIcon === ic ? styles.catIconBtnActive : ''}`}
                    onClick={() => setNewCatIcon(ic)}
                  >
                    {ic}
                  </button>
                ))}
              </div>
              <div className={styles.catColorPicker}>
                {CAT_COLORS.map((c) => (
                  <button
                    key={c}
                    className={`${styles.catColorBtn} ${newCatColor === c ? styles.catColorBtnActive : ''}`}
                    style={{ background: c }}
                    onClick={() => setNewCatColor(c)}
                  />
                ))}
              </div>
              <input
                className={styles.authInput}
                type="text"
                placeholder={t.settings.categoryNamePlaceholder}
                value={newCatName}
                onChange={(e) => { setNewCatName(e.target.value); setCatError('') }}
                onKeyDown={(e) => e.key === 'Enter' && handleAddCategory()}
                autoFocus
              />
              {catError && <p className={styles.authError}>{catError}</p>}
              <div className={styles.addCatActions}>
                <button className={styles.authSubmitBtn} style={{ flex: 1 }} onClick={handleAddCategory}>
                  {t.common.add}
                </button>
                <button
                  className={styles.addCatCancelBtn}
                  onClick={() => { setShowAddCat(false); setNewCatName(''); setCatError('') }}
                >
                  {t.common.cancel}
                </button>
              </div>
            </div>
          )}

          {!showAddCat && (
            <>
              {customCategories.length > 0 && <div className={styles.rowSeparator} />}
              <button className={styles.addCatBtn} onClick={() => setShowAddCat(true)}>
                {t.settings.addCategory}
              </button>
            </>
          )}
        </div>
        <p className={styles.sectionNote}>{t.settings.categoryNote}</p>
      </div>

      {/* Kalkulator brutto / netto */}
      <div className={styles.section}>
        <p className={styles.sectionLabel}>Wynagrodzenie brutto → netto</p>
        <div className={styles.group}>

          {/* Brutto input */}
          <div className={styles.taxGrossRow}>
            <p className={styles.taxGrossLabel}>Brutto</p>
            <div className={styles.taxGrossInputWrap}>
              <input
                className={styles.taxGrossInput}
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={taxGross}
                onChange={e => setTaxGross(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))}
              />
              <span className={styles.taxGrossCurrency}>{currencySymbol}</span>
            </div>
          </div>

          <div className={styles.rowSeparator} />

          {/* Presety krajowe */}
          <div className={styles.taxPresetsWrap}>
            <p className={styles.taxPresetsLabel}>Preset kraju</p>
            <div className={styles.taxPresets}>
              {TAX_PRESETS.map(p => (
                <button
                  key={p.id}
                  className={`${styles.taxPresetBtn} ${activePreset === p.id ? styles.taxPresetBtnActive : ''}`}
                  onClick={() => applyTaxPreset(p)}
                  title={p.note}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {activePreset && (
              <p className={styles.taxPresetNote}>
                ⚠ {TAX_PRESETS.find(p => p.id === activePreset)?.note}. Dostosuj do swojego paska płac.
              </p>
            )}
          </div>

          <div className={styles.rowSeparator} />

          {/* Linie potrąceń */}
          <div className={styles.taxDeductionsWrap}>
            <p className={styles.taxDeductionsTitle}>Potrącenia</p>
            {taxDeductions.length === 0 && (
              <p className={styles.taxDeductionsEmpty}>Brak potrąceń — dodaj lub wybierz preset</p>
            )}
            {taxDeductions.map(d => (
              <div key={d.id} className={styles.taxDeductionRow}>
                <input
                  className={styles.taxDeductionName}
                  type="text"
                  placeholder="Nazwa (np. ZUS, podatek)"
                  value={d.name}
                  onChange={e => updateTaxDeduction(d.id, 'name', e.target.value)}
                />
                <div className={styles.taxTypeToggle}>
                  <button
                    className={`${styles.taxTypeBtn} ${d.type === 'percent' ? styles.taxTypeBtnActive : ''}`}
                    onClick={() => updateTaxDeduction(d.id, 'type', 'percent')}
                  >%</button>
                  <button
                    className={`${styles.taxTypeBtn} ${d.type === 'fixed' ? styles.taxTypeBtnActive : ''}`}
                    onClick={() => updateTaxDeduction(d.id, 'type', 'fixed')}
                  >{currencySymbol}</button>
                </div>
                <input
                  className={styles.taxDeductionValue}
                  type="text"
                  inputMode="decimal"
                  placeholder={d.type === 'percent' ? '0' : '0'}
                  value={d.value}
                  onChange={e => updateTaxDeduction(d.id, 'value', e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))}
                />
                <button className={styles.taxDeductionDelete} onClick={() => removeTaxDeduction(d.id)}>✕</button>
              </div>
            ))}
            <button className={styles.taxAddBtn} onClick={addTaxDeduction}>
              + Dodaj potrącenie
            </button>
          </div>

          <div className={styles.rowSeparator} />

          {/* Wynik */}
          <div className={styles.taxResult}>
            <div className={styles.taxResultRow}>
              <span className={styles.taxResultLabel}>Potrącenia</span>
              <span className={styles.taxResultDeductions}>
                − {formatAmount(Math.round(taxTotalDeducted))}
                {grossNum > 0 && <span className={styles.taxResultPct}> ({taxDeductionPct.toFixed(1)}%)</span>}
              </span>
            </div>
            <div className={styles.taxResultRow}>
              <span className={styles.taxResultNetLabel}>Netto do wypłaty</span>
              <span className={styles.taxResultNet}>{formatAmount(Math.round(taxNet))}</span>
            </div>
          </div>

          <button
            className={styles.taxApplyBtn}
            onClick={applyTaxToSalary}
            disabled={taxNet <= 0}
          >
            {taxApplied ? '✓ Zapisano jako wypłata' : `Użyj ${formatAmount(Math.round(taxNet))} jako wypłatę →`}
          </button>
        </div>
        <p className={styles.sectionNote}>
          Wartości presetów są orientacyjne i zależą od Twojego progu podatkowego. Zawsze weryfikuj z paskiem płac.
        </p>
      </div>

      {/* Profil */}
      <div className={styles.section}>
        <p className={styles.sectionLabel}>{t.settings.profileSection}</p>
        <div className={styles.group}>
          <div className={styles.row}>
            <p className={styles.rowTitle}>{t.settings.profileName}</p>
            <p className={styles.rowValue}>{profile.name || '—'}</p>
          </div>
          <div className={styles.rowSeparator} />
          <div className={styles.row}>
            <p className={styles.rowTitle}>{t.settings.defaultSalary}</p>
            <p className={styles.rowValue}>
              {formatAmount(profile.salary)}
            </p>
          </div>
          <div className={styles.rowSeparator} />
          <div className={styles.row}>
            <div className={styles.rowLeft}>
              <p className={styles.rowTitle}>{t.settings.salaryDay}</p>
              <p className={styles.rowSub} style={{ fontSize: 11, marginTop: 2 }}>{t.settings.salaryDayNote}</p>
            </div>
            <select
              className={styles.salaryDaySelect}
              value={profile.salaryDay ?? 1}
              onChange={e => setProfile({ salaryDay: parseInt(e.target.value) })}
            >
              {Array.from({ length: 28 }, (_, i) => i + 1).map(d => (
                <option key={d} value={d}>{d}.</option>
              ))}
            </select>
          </div>
        </div>
        <p className={styles.sectionNote}>{t.settings.salaryNote}</p>
      </div>

      {/* Tryb rozliczenia */}
      <div className={styles.section}>
        <p className={styles.sectionLabel}>Tryb rozliczenia</p>
        <div className={styles.group}>
          <div className={styles.row}>
            <div className={styles.rowLeft}>
              <p className={styles.rowTitle}>Typ wynagrodzenia</p>
            </div>
            <div className={styles.themeToggle}>
              <button
                className={`${styles.themeBtn} ${payMode === 'salary' ? styles.themeBtnActive : ''}`}
                onClick={() => setSettings({ payMode: 'salary' })}
              >
                Etat
              </button>
              <button
                className={`${styles.themeBtn} ${payMode === 'freelance' ? styles.themeBtnActive : ''}`}
                onClick={() => setSettings({ payMode: 'freelance' })}
              >
                Freelance
              </button>
            </div>
          </div>
          {payMode === 'freelance' && (
            <>
              <div className={styles.rowSeparator} />
              <div className={styles.row}>
                <div className={styles.rowLeft}>
                  <p className={styles.rowTitle}>Wystawiam fakturę</p>
                  <p className={styles.rowSub}>dnia miesiąca pracy</p>
                </div>
                <select
                  className={styles.salaryDaySelect}
                  value={invoiceDay}
                  onChange={e => setSettings({ invoiceDay: parseInt(e.target.value) })}
                >
                  {Array.from({ length: 28 }, (_, i) => i + 1).map(d => (
                    <option key={d} value={d}>{d}.</option>
                  ))}
                  <option value={29}>29.</option>
                  <option value={30}>30.</option>
                  <option value={31}>Ostatni</option>
                </select>
              </div>
              <div className={styles.rowSeparator} />
              <div className={styles.row}>
                <div className={styles.rowLeft}>
                  <p className={styles.rowTitle}>Wypłata przychodzi</p>
                  <p className={styles.rowSub}>
                    {paymentMonthOffset === 0 ? 'tego samego miesiąca' : paymentMonthOffset === 1 ? 'następnego miesiąca' : `za ${paymentMonthOffset} miesiące`}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <select
                    className={styles.salaryDaySelect}
                    value={profile.salaryDay ?? 20}
                    onChange={e => setProfile({ salaryDay: parseInt(e.target.value) })}
                  >
                    {Array.from({ length: 28 }, (_, i) => i + 1).map(d => (
                      <option key={d} value={d}>{d}.</option>
                    ))}
                  </select>
                  <select
                    className={styles.salaryDaySelect}
                    value={paymentMonthOffset}
                    onChange={e => setSettings({ paymentMonthOffset: parseInt(e.target.value) })}
                  >
                    <option value={0}>ten sam mies.</option>
                    <option value={1}>+1 miesiąc</option>
                    <option value={2}>+2 miesiące</option>
                  </select>
                </div>
              </div>
            </>
          )}
        </div>
        <p className={styles.sectionNote}>
          {payMode === 'freelance'
            ? `Faktura ${invoiceDay === 31 ? 'ostatniego' : invoiceDay + '.'} dnia miesiąca · Wypłata ${profile.salaryDay ?? 20}. dnia ${paymentMonthOffset === 0 ? 'tego samego miesiąca' : paymentMonthOffset === 1 ? 'następnego miesiąca' : `za ${paymentMonthOffset} miesiące`}. Godziny rozliczane wg miesiąca kalendarzowego.`
            : 'Etat: wypłata w stałym dniu każdego miesiąca.'}
        </p>
      </div>

      {/* Własny klucz Gemini: tylko w wersji web, aplikacje w sklepach nie mają AI */}
      {!isNative() && <div className={styles.section}>
        <p className={styles.sectionLabel}>AI — automatyczna kategoryzacja</p>
        <div className={styles.group}>
          <div className={styles.aiKeyRow}>
            <input
              className={styles.aiKeyInput}
              type={showGeminiKey ? 'text' : 'password'}
              placeholder="Klucz API Google Gemini (opcjonalnie)"
              value={geminiInput}
              onChange={e => { setGeminiInput(e.target.value); setGeminiSaved(false) }}
              autoComplete="off"
              spellCheck={false}
            />
            <button className={styles.aiKeyToggle} onClick={() => setShowGeminiKey(v => !v)} type="button">
              {showGeminiKey ? '🙈' : '👁'}
            </button>
            <button
              className={styles.aiKeySave}
              onClick={saveGeminiKey}
              disabled={geminiInput.trim() === geminiKey}
            >
              {geminiSaved ? '✓' : geminiInput.trim() ? 'Zgadzam się i zapisz' : 'Zapisz'}
            </button>
          </div>
          {geminiKey && (
            <div className={styles.aiKeyStatus}>
              <span className={styles.aiKeyDot} />
              <span>AI aktywne — transakcje bez kategorii będą automatycznie oznaczone przy imporcie</span>
            </div>
          )}
        </div>
        <p className={styles.sectionNote}>
          Darmowy klucz: <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-blue)' }}>aistudio.google.com</a> → Get API Key.{' '}
          Zapisując klucz, zgadzasz się na wysyłanie opisów transakcji bez kategorii do Google Gemini. Klucz zostaje tylko na tym urządzeniu. Usuń go, żeby cofnąć zgodę.
        </p>
      </div>}

      {/* Dane */}
      <div className={styles.section}>
        <p className={styles.sectionLabel}>Dane</p>
        <div className={styles.group}>
          <button className={styles.dataBtn} style={{ color: 'var(--accent-blue)' }} onClick={handleExport}>Eksportuj dane</button>
          <div className={styles.rowSeparator} />
          <button className={styles.dataBtn} style={{ color: 'var(--accent-blue)' }} onClick={() => backupInputRef.current?.click()}>Wczytaj kopię</button>
          <input ref={backupInputRef} type="file" accept=".json,application/json" onChange={handleImportBackup} style={{ display: 'none' }} />
          {backupMsg && <p className={styles.confirmText} role="status" style={{ padding: '0 16px 12px' }}>{backupMsg}</p>}
          <div className={styles.rowSeparator} />
          {confirmClear === 'expenses' ? (
            <div className={styles.confirmBox}>
              <p className={styles.confirmText}>Usunąć wszystkie wydatki{user ? ' z tego urządzenia i z chmury' : ''}? Tej operacji nie można cofnąć.</p>
              <div className={styles.confirmActions}>
                <button className={styles.confirmYes} onClick={() => { clearExpenses(); setConfirmClear(null) }}>Usuń wydatki</button>
                <button className={styles.confirmNo} onClick={() => setConfirmClear(null)}>Anuluj</button>
              </div>
            </div>
          ) : (
            <button className={styles.dataBtn} onClick={() => setConfirmClear('expenses')}>
              Wyczyść wszystkie wydatki
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M9 18l6-6-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </button>
          )}
          <div className={styles.rowSeparator} />
          {confirmClear === 'all' ? (
            <div className={styles.confirmBox}>
              <p className={styles.confirmText}>{user ? 'Wylogować i usunąć dane z tego urządzenia? Dane w chmurze zostaną.' : 'Zresetować całą aplikację? Wszystkie dane zostaną usunięte.'}</p>
              <div className={styles.confirmActions}>
                <button className={styles.confirmYes} onClick={handleResetAll}>Resetuj wszystko</button>
                <button className={styles.confirmNo} onClick={() => setConfirmClear(null)}>Anuluj</button>
              </div>
            </div>
          ) : (
            <button className={styles.dataBtn} onClick={() => setConfirmClear('all')}>
              Resetuj wszystko
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M9 18l6-6-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </button>
          )}
        </div>
        <p className={styles.sectionNote}>
          {user
            ? 'Wyczyszczenie wydatków usuwa je też z chmury. Reset wylogowuje i czyści tylko to urządzenie.'
            : 'Dane są zapisane tylko na tym urządzeniu.'}
        </p>
      </div>

      {/* Prawne */}
      <div className={styles.section}>
        <p className={styles.sectionLabel}>{t.settings.legal}</p>
        <div className={styles.group}>
          <Link to="/privacy" style={{ textDecoration: 'none' }}>
            <div className={styles.row}>
              <p className={styles.rowTitle}>{t.settings.privacyPolicy}</p>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{ color: 'var(--text-tertiary)', flexShrink: 0 }}>
                <path d="M9 18l6-6-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
          </Link>
        </div>
        <p className={styles.sectionNote} style={{ textAlign: 'center', paddingTop: 20, paddingBottom: 8 }}>
          Lucent v{version}
        </p>
      </div>
    </div>
  )
}
