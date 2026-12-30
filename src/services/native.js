import { registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { App } from '@capacitor/app'
import { isNative, hasNotificationPermission, scheduleDailyReminder } from './notifications.js'

const WindowTheme = registerPlugin('WindowTheme') // android/.../WindowThemePlugin.java

function handleBack() {
  // Najpierw zamyka otwarte okienko (wierzchnie jest ostatnie)
  const backdrop = [...document.querySelectorAll('[data-back-closes]')].at(-1)
  if (backdrop) { backdrop.click(); return }

  // Nie używamy canGoBack z Androida: WebView pomija w nim część przejść między ekranami
  if (window.location.pathname === '/' || window.location.pathname === '/setup') App.exitApp()
  else if (window.history.state?.idx > 0) window.history.back()
  else window.location.replace('/')
}

export async function initNative(settings) {
  if (!isNative()) return
  App.addListener('backButton', handleBack)

  // Odnawia przypomnienie, np. po aktualizacji aplikacji
  if (settings?.dailyReminder && await hasNotificationPermission()) {
    await scheduleDailyReminder(settings.reminderTime, settings.language)
  }
}

// Paski systemowe w kolorze motywu aplikacji, a nie telefonu
export async function applyNativeTheme(theme) {
  if (!isNative()) return
  const light = theme === 'light'
  try {
    await SystemBars.setStyle({ style: light ? SystemBarsStyle.Light : SystemBarsStyle.Dark })
    await WindowTheme.setBackground({ color: light ? '#f2f2f7' : '#000000' })
  } catch { /* na iOS tej wtyczki nie ma */ }
}
