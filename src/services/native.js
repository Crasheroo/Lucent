import { App } from '@capacitor/app'
import { isNative, hasNotificationPermission, scheduleDailyReminder } from './notifications.js'

export async function initNative(settings) {
  if (!isNative()) return

  // Systemowy przycisk „wstecz”: poprzedni ekran, a na głównym wyjście z aplikacji
  App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack && window.location.pathname !== '/') window.history.back()
    else App.exitApp()
  })

  // Odnawia przypomnienie, np. po aktualizacji aplikacji
  if (settings?.dailyReminder && await hasNotificationPermission()) {
    await scheduleDailyReminder(settings.reminderTime, settings.language)
  }
}
