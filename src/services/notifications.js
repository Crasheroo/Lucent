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

  const at = new Date()
  at.setSeconds(0, 0)
  at.setHours(h, m)
  if (at <= new Date()) at.setDate(at.getDate() + 1)

  const body = lang === 'pl'
    ? 'Czy zapisałeś wydatki z dzisiaj?'
    : "Did you log today's expenses?"

  await LocalNotifications.schedule({
    notifications: [{
      id: REMINDER_ID,
      title: 'Lucent',
      body,
      schedule: { at, every: 'day', repeats: true },
      channelId: 'reminders',
      smallIcon: 'ic_stat_icon_config_sample',
      sound: null,
    }],
  })
}

export async function cancelDailyReminder() {
  if (!isNative()) return
  try {
    await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] })
  } catch {}
}
