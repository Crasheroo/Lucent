import { useMemo } from 'react'
import useStore from '../store/useStore.js'
import { recurringTotals } from '../services/analysis.js'

// Stałe płatności doliczane do wydatków, bez tych, które są już zapisane jako wydatek
// (np. czynsz z wyciągu bankowego), żeby nic nie liczyło się dwa razy.
//   pending: do doliczenia w bieżącym okresie
//   extra:   do doliczenia do średniej z historii
export function useRecurringTotals() {
  const expenses = useStore((s) => s.expenses)
  const recurring = useStore((s) => s.recurring)
  const salaryDay = useStore((s) => s.profile?.salaryDay ?? 1)
  const today = new Date().toDateString()
  return useMemo(
    () => recurringTotals({ expenses, recurring, salaryDay, now: new Date() }),
    [expenses, recurring, salaryDay, today]
  )
}
