import { Filesystem, Directory, Encoding } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import useStore from '../store/useStore.js'
import { isNative } from './notifications.js'
import { extractSyncData, validateCloudData } from './supabaseSync.js'
import { mergeSyncData } from './syncMerge.js'
import { localDateStr } from '../utils/dates.js'

const FORMAT = 'lucent-backup'

// Kopia zawiera wszystkie dane oprócz klucza API
export async function exportBackup() {
  const name = `lucent-kopia-${localDateStr()}.json`
  const data = JSON.stringify(
    { format: FORMAT, version: 1, exportedAt: new Date().toISOString(), data: extractSyncData(useStore.getState()) },
    null, 2
  )

  if (isNative()) {
    const { uri } = await Filesystem.writeFile({
      path: name, data, directory: Directory.Cache, encoding: Encoding.UTF8,
    })
    try {
      await Share.share({ title: name, files: [uri] })
    } catch (e) {
      if (!/cancel/i.test(e?.message || '')) throw e // zamknięcie okna udostępniania to nie błąd
    }
    return
  }

  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

// Dokłada dane z kopii do obecnych, niczego nie usuwa. Zwraca liczbę dodanych wydatków.
export async function importBackup(file) {
  let parsed
  try { parsed = JSON.parse(await file.text()) } catch { parsed = null }
  if (parsed?.format !== FORMAT || !parsed.data) throw new Error('To nie jest plik kopii Lucent')

  const state = useStore.getState()
  const local = extractSyncData(state)
  const merged = mergeSyncData(local, validateCloudData(parsed.data), null)
  // Obecny profil i ustawienia zostają, chyba że aplikacja nie jest jeszcze skonfigurowana
  if (local.profile?.setupDone) merged.profile = local.profile
  merged.settings = { ...local.settings, geminiApiKey: state.settings?.geminiApiKey || '' }
  useStore.setState(merged)
  return merged.expenses.length - local.expenses.length
}
