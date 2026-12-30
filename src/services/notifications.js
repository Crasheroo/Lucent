import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'

const REMINDER_ID = 1001

export const isNative = () => Capacitor.isNativePlatform()

export async function hasNotificationPermission() {
  if (!isNative()) return false
  const { display } = await LocalNotifications.checkPermissions()
  return display === 'granted'
}

export async function requestNotificationPermission() {
  if (!isNative()) return false
  const { display } = await LocalNotifications.requestPermissions()
  return display === 'granted'
}

export async function scheduleDailyReminder(time = '21:00', lang = 'pl') {
  if (!isNative()) return
  const [h, m] = time.split(':').map(Number)

  await cancelDailyReminder()

  // Bez kanału Android 8+ po cichu odrzuca powiadomienie (iOS kanałów nie ma)
  if (Capacitor.getPlatform() === 'android') {
    await LocalNotifications.createChannel({
      id: 'reminders',
      name: lang === 'pl' ? 'Przypomnienia' : 'Reminders',
      importance: 3,
    })
  }

  const body = lang === 'pl'
    ? 'Czy zapisałeś wydatki z dzisiaj?'
    : "Did you log today's expenses?"

  await LocalNotifications.schedule({
    notifications: [{
      id: REMINDER_ID,
      title: 'Lucent',
      body,
      schedule: { on: { hour: h, minute: m }, allowWhileIdle: true },
      channelId: 'reminders',
      smallIcon: 'ic_stat_lucent',
    }],
  })
}

export async function cancelDailyReminder() {
  if (!isNative()) return
  try {
    await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] })
  } catch {}
}
