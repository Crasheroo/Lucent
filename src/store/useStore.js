import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const useStore = create(
  persist(
    (set, get) => ({
      // === PROFIL ===
      profile: {
        name: '',
        salary: 0,
        currency: 'PLN',
        setupDone: false,
        salaryDay: 1,
        hourlyRate: 0,
      },
      setProfile: (data) =>
        set((s) => ({ profile: { ...s.profile, ...data } })),

      // === WYDATKI ===
      expenses: [],
      addExpense: (expense) =>
        set((s) => ({
          expenses: [
            { ...expense, id: crypto.randomUUID(), date: expense.date || new Date().toISOString() },
            ...s.expenses,
          ],
        })),
      editExpense: (id, data) =>
        set((s) => ({
          expenses: s.expenses.map((e) => (e.id === id ? { ...e, ...data } : e)),
        })),
      setCategoryForMany: (ids, category) =>
        set((s) => {
          const chosen = new Set(ids)
          return { expenses: s.expenses.map((e) => (chosen.has(e.id) ? { ...e, category } : e)) }
        }),
      deleteExpense: (id) =>
        set((s) => ({ expenses: s.expenses.filter((e) => e.id !== id) })),
      clearExpenses: () => set({ expenses: [] }),

      // === PRZYCHODY (jednorazowe/dodatkowe) ===
      incomes: [],
      addIncome: (income) =>
        set((s) => ({
          incomes: [
            { ...income, id: crypto.randomUUID(), date: income.date || new Date().toISOString() },
            ...s.incomes,
          ],
        })),
      deleteIncome: (id) =>
        set((s) => ({ incomes: s.incomes.filter((i) => i.id !== id) })),

      // === PŁATNOŚCI CYKLICZNE ===
      recurring: [],
      addRecurring: (item) =>
        set((s) => ({
          recurring: [
            { ...item, id: crypto.randomUUID(), active: true, suspendedMonths: [] },
            ...s.recurring,
          ],
        })),
      editRecurring: (id, data) =>
        set((s) => ({
          recurring: s.recurring.map((r) => (r.id === id ? { ...r, ...data } : r)),
        })),
      deleteRecurring: (id) =>
        set((s) => ({ recurring: s.recurring.filter((r) => r.id !== id) })),
      toggleRecurring: (id) =>
        set((s) => ({
          recurring: s.recurring.map((r) =>
            r.id === id ? { ...r, active: !r.active } : r
          ),
        })),
      toggleRecurringSuspendMonth: (id) => {
        const now = new Date()
        const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
        set((s) => ({
          recurring: s.recurring.map((r) => {
            if (r.id !== id) return r
            const months = r.suspendedMonths || []
            return {
              ...r,
              suspendedMonths: months.includes(month)
                ? months.filter((m) => m !== month)
                : [...months, month],
            }
          }),
        }))
      },

      // === AUTH ===
      user: null,
      syncing: false,
      recoveryMode: false,
      syncOwner: null, // konto, z którym ostatnio zsynchronizowano te dane
      syncBase: null,  // odcisk danych z ostatniej udanej synchronizacji
      syncVersion: null, // updated_at wiersza w chmurze z tej synchronizacji
      setUser: (user) => set({ user }),
      setSyncing: (syncing) => set({ syncing }),
      setRecoveryMode: (v) => set({ recoveryMode: v }),

      // === USTAWIENIA ===
      settings: {
        theme: 'dark',
        accent: '#0a84ff',
        language: 'pl',
        currency: 'PLN',
        dailyReminder: false,
        reminderTime: '21:00',
      },
      setSettings: (data) =>
        set((s) => ({ settings: { ...s.settings, ...data } })),

      // === WYPŁATY MIESIĘCZNE ===
      monthlySalaries: [],
      setMonthlySalary: (year, month, amount) =>
        set((s) => {
          const exists = s.monthlySalaries.find((ms) => ms.year === year && ms.month === month)
          if (exists) {
            return {
              monthlySalaries: s.monthlySalaries.map((ms) =>
                ms.year === year && ms.month === month ? { ...ms, amount } : ms
              ),
            }
          }
          return { monthlySalaries: [...s.monthlySalaries, { year, month, amount }] }
        }),

      // === GODZINY PRACY ===
      workEntries: [],
      addWorkEntry: (entry) =>
        set((s) => ({
          workEntries: [
            { ...entry, id: crypto.randomUUID() },
            ...s.workEntries,
          ],
        })),
      editWorkEntry: (id, data) =>
        set((s) => ({
          workEntries: s.workEntries.map((e) => (e.id === id ? { ...e, ...data } : e)),
        })),
      deleteWorkEntry: (id) =>
        set((s) => ({ workEntries: s.workEntries.filter((e) => e.id !== id) })),

      // === BUDGETY KATEGORII ===
      categoryBudgets: {},
      setCategoryBudget: (category, amount) =>
        set((s) => ({
          categoryBudgets: { ...s.categoryBudgets, [category]: amount },
        })),
      removeCategoryBudget: (category) =>
        set((s) => {
          const next = { ...s.categoryBudgets }
          delete next[category]
          return { categoryBudgets: next }
        }),

      // === STREAK ===
      streak: {
        count: 0,
        longest: 0,
        lastCheckedDate: null, // 'YYYY-MM-DD' of last day we advanced the counter
      },
      updateStreak: (data) =>
        set((s) => ({ streak: { ...s.streak, ...data } })),

      // === MERCHANT CACHE ===
      merchantCache: {},
      updateMerchantCache: (entries) =>
        set((s) => ({ merchantCache: { ...s.merchantCache, ...entries } })),

      // === WŁASNE KATEGORIE ===
      customCategories: [],
      addCustomCategory: (cat) =>
        set((s) => ({
          customCategories: [...s.customCategories, { ...cat, id: cat.id || 'custom_' + Date.now() }],
        })),
      deleteCustomCategory: (id) =>
        set((s) => ({ customCategories: s.customCategories.filter((c) => c.id !== id) })),

      // === CELE OSZCZĘDNOŚCIOWE ===
      goals: [],
      addGoal: (goal) =>
        set((s) => ({
          goals: [
            { ...goal, id: crypto.randomUUID(), currentAmount: goal.currentAmount || 0, createdAt: new Date().toISOString() },
            ...s.goals,
          ],
        })),
      editGoal: (id, data) =>
        set((s) => ({
          goals: s.goals.map((g) => (g.id === id ? { ...g, ...data } : g)),
        })),
      deleteGoal: (id) =>
        set((s) => ({ goals: s.goals.filter((g) => g.id !== id) })),
      addToGoal: (id, amount) =>
        set((s) => ({
          goals: s.goals.map((g) =>
            g.id === id ? { ...g, currentAmount: Math.min(g.currentAmount + amount, g.targetAmount) } : g
          ),
        })),

      // === KALKULATOR BRUTTO/NETTO ===
      taxProfile: {
        gross: 0,
        deductions: [], // [{ id, name, type: 'percent'|'fixed', value }]
      },
      setTaxProfile: (data) =>
        set((s) => ({ taxProfile: { ...s.taxProfile, ...data } })),

      // === RESET ===
      resetStore: () => set((s) => ({
        settings: { ...s.settings, geminiApiKey: '' },
        syncOwner: null,
        syncBase: null,
        syncVersion: null,
        profile: { name: '', salary: 0, currency: 'PLN', setupDone: false, salaryDay: 1, hourlyRate: 0 },
        expenses: [],
        incomes: [],
        recurring: [],
        goals: [],
        monthlySalaries: [],
        categoryBudgets: {},
        customCategories: [],
        merchantCache: {},
        streak: { count: 0, longest: 0, lastCheckedDate: null },
        user: null,
        syncing: false,
        taxProfile: { gross: 0, deductions: [] },
        workEntries: [],
      })),

      // === HELPERS ===
      getSalaryForMonth: (year, month) => {
        const { monthlySalaries, profile } = get()
        const entry = monthlySalaries.find((ms) => ms.year === year && ms.month === month)
        return entry ? entry.amount : profile.salary
      },

      getCurrentMonthExpenses: () => {
        const { expenses } = get()
        const now = new Date()
        return expenses.filter((e) => {
          const d = new Date(e.date)
          return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
        })
      },

      getMonthlyRecurringTotal: () => {
        const { recurring } = get()
        const now = new Date()
        const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
        return recurring
          .filter((r) => r.active)
          .filter((r) => !(r.suspendedMonths || []).includes(month))
          .reduce((sum, r) => {
            if (r.frequency === 'monthly') return sum + r.amount
            if (r.frequency === 'yearly') return sum + r.amount / 12
            if (r.frequency === 'weekly') return sum + r.amount * 4.33
            return sum + r.amount
          }, 0)
      },
    }),
    {
      name: 'lucent-storage',
      version: 1,
      partialize: ({ recoveryMode, setRecoveryMode, ...rest }) => rest,
      onRehydrateStorage: () => (_state, error) => {
        if (error && import.meta.env.DEV) console.error('Failed to rehydrate store:', error)
      },
    }
  )
)

export default useStore
