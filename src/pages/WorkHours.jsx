import React, { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import useStore from '../store/useStore.js'
import { useFormatCurrency } from '../hooks/useFormatCurrency.js'
import { localDateStr } from '../utils/dates.js'
import { getPayPeriod } from '../utils/payPeriod.js'
import styles from './WorkHours.module.css'

const MONTH_NAMES  = ['Styczeń','Luty','Marzec','Kwiecień','Maj','Czerwiec','Lipiec','Sierpień','Wrzesień','Październik','Listopad','Grudzień']
const DAY_HEADERS  = ['Pon','Wt','Śr','Czw','Pt','Sob','Nd']
const HOUR_PRESETS = [4, 6, 7, 8, 10, 12]

export default function WorkHours() {
  const navigate = useNavigate()
  const fmt = useFormatCurrency()
  const { profile, setProfile, settings, workEntries, addWorkEntry, editWorkEntry, deleteWorkEntry, setMonthlySalary } = useStore()

  const now      = new Date()
  const todayStr = localDateStr(now)
  const accent   = settings?.accent || '#0a84ff'

  const [year, setYear]   = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth())

  const [showModal, setShowModal]             = useState(false)
  const [editId, setEditId]                   = useState(null)
  const [entryDate, setEntryDate]             = useState('')
  const [entryHours, setEntryHours]           = useState('')
  const [entryNote, setEntryNote]             = useState('')
  const [appliedFlash, setAppliedFlash]       = useState(false)
  const [rateInput, setRateInput]             = useState('')
  const [editingRate, setEditingRate]         = useState(false)
  const [deleteConfirmId, setDeleteConfirmId] = useState(null)
  const [monthHoursInput, setMonthHoursInput] = useState('')
  const [distributeFlash, setDistributeFlash] = useState(false)

  const monthEntries = useMemo(() =>
    (workEntries || [])
      .filter(e => { const d = new Date(e.date); return d.getFullYear() === year && d.getMonth() === month })
      .sort((a, b) => new Date(b.date) - new Date(a.date)),
    [workEntries, year, month]
  )

  const totalHours  = useMemo(() => monthEntries.reduce((s, e) => s + (Number(e.hours) || 0), 0), [monthEntries])
  const daysLogged  = monthEntries.length
  const hourlyRate  = profile?.hourlyRate || 0
  const totalEarned = totalHours * hourlyRate

  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth()

  // Calendar grid cells
  const calendarCells = useMemo(() => {
    const firstDow = new Date(year, month, 1).getDay() // 0=Sun
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const offset = firstDow === 0 ? 6 : firstDow - 1 // shift to Mon=0
    const pad = (n) => String(n).padStart(2, '0')
    const cells = Array(offset).fill(null)
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${pad(month + 1)}-${pad(d)}`
      const entry   = (workEntries || []).find(e => e.date.slice(0, 10) === dateStr)
      const dow     = new Date(year, month, d).getDay()
      cells.push({ day: d, dateStr, entry, isToday: dateStr === todayStr, isWeekend: dow === 0 || dow === 6 })
    }
    return cells
  }, [workEntries, year, month, todayStr])

  const isFreelance = settings?.payMode === 'freelance'
  const salaryDay = profile?.salaryDay ?? 1

  // Pay period for the viewed month — used only in salary (etat) mode
  const payPeriodForMonth = useMemo(() => {
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const day = Math.min(salaryDay, daysInMonth)
    return getPayPeriod(new Date(year, month, day), salaryDay)
  }, [year, month, salaryDay])

  // Working days (Mon–Fri) for bulk distribution:
  // Freelance → calendar month; Salary → pay period
  const workingDays = useMemo(() => {
    const pad = (n) => String(n).padStart(2, '0')
    const days = []
    if (isFreelance) {
      const daysInMonth = new Date(year, month + 1, 0).getDate()
      for (let d = 1; d <= daysInMonth; d++) {
        const dow = new Date(year, month, d).getDay()
        if (dow !== 0 && dow !== 6) days.push(`${year}-${pad(month + 1)}-${pad(d)}`)
      }
    } else {
      const cur = new Date(payPeriodForMonth.start)
      while (cur <= payPeriodForMonth.end) {
        const dow = cur.getDay()
        if (dow !== 0 && dow !== 6) {
          days.push(`${cur.getFullYear()}-${pad(cur.getMonth() + 1)}-${pad(cur.getDate())}`)
        }
        cur.setDate(cur.getDate() + 1)
      }
    }
    return days
  }, [isFreelance, year, month, payPeriodForMonth])

  const prevMonth = () => {
    if (month === 0) { setYear(y => y - 1); setMonth(11) } else setMonth(m => m - 1)
  }
  const nextMonth = () => {
    if (year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth())) return
    if (month === 11) { setYear(y => y + 1); setMonth(0) } else setMonth(m => m + 1)
  }

  const openAdd = (date = todayStr) => {
    setEditId(null); setEntryDate(date); setEntryHours(''); setEntryNote(''); setShowModal(true)
  }
  const openEdit = (entry) => {
    setEditId(entry.id); setEntryDate(entry.date.slice(0, 10)); setEntryHours(String(entry.hours)); setEntryNote(entry.note || ''); setShowModal(true)
  }

  const handleCellTap = (cell) => {
    if (!cell) return
    if (cell.entry) openEdit(cell.entry)
    else openAdd(cell.dateStr)
  }

  const handleSave = () => {
    const h = parseFloat(entryHours)
    if (!entryDate || isNaN(h) || h <= 0) return
    const data = { date: entryDate, hours: h, note: entryNote.trim() }
    if (editId) editWorkEntry(editId, data)
    else addWorkEntry(data)
    setShowModal(false)
  }

  const handleDelete = (id) => { deleteWorkEntry(id); setDeleteConfirmId(null); setShowModal(false) }

  const handleApply = () => {
    if (totalEarned <= 0) return
    setMonthlySalary(year, month, Math.round(totalEarned))
    setAppliedFlash(true)
    setTimeout(() => setAppliedFlash(false), 2000)
  }

  const handleMonthDistribute = () => {
    const total = parseFloat(monthHoursInput)
    if (isNaN(total) || total <= 0 || workingDays.length === 0) return
    const count = workingDays.length
    // Floor to 0.5h so all days get a "clean" value
    const base = Math.floor(total / count * 2) / 2
    // How many days need an extra +0.5h to hit the exact total
    const extraCount = Math.round((total - base * count) * 2)
    workingDays.forEach((dateStr, i) => {
      const h = base + (i < extraCount ? 0.5 : 0)
      const existing = (workEntries || []).find(e => e.date.slice(0, 10) === dateStr)
      if (existing) editWorkEntry(existing.id, { ...existing, hours: h })
      else addWorkEntry({ date: dateStr, hours: h, note: '' })
    })
    setMonthHoursInput('')
    setDistributeFlash(true)
    setTimeout(() => setDistributeFlash(false), 2000)
  }

  const handleRateSave = () => {
    const r = parseFloat(rateInput)
    if (!isNaN(r) && r >= 0) setProfile({ hourlyRate: r })
    setEditingRate(false)
  }

  const isNextDisabled = year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth())

  return (
    <div className={styles.page}>

      {/* Header */}
      <div className={styles.header}>
        <button className={styles.backBtn} onClick={() => navigate('/')}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M19 12H5M12 5l-7 7 7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
        <h1 className={styles.title}>Godziny pracy</h1>
        <button className={styles.rateBtn} onClick={() => { setRateInput(String(hourlyRate || '')); setEditingRate(true) }}>
          {hourlyRate > 0 ? `${fmt(hourlyRate)}/h` : '+ Stawka'}
        </button>
      </div>

      {/* Month nav */}
      <div className={styles.monthNav}>
        <button className={styles.monthArrow} onClick={prevMonth}>‹</button>
        <span className={styles.monthLabel}>{MONTH_NAMES[month]} {year}</span>
        <button
          className={styles.monthArrow}
          onClick={nextMonth}
          style={{ opacity: isNextDisabled ? 0.25 : 1, pointerEvents: isNextDisabled ? 'none' : 'auto' }}
        >›</button>
      </div>

      {/* Calendar */}
      <div className={styles.calendarWrap}>
        {/* Day headers */}
        <div className={styles.calGrid}>
          {DAY_HEADERS.map(d => (
            <div key={d} className={styles.calHeader}>{d}</div>
          ))}
        </div>
        {/* Day cells */}
        <div className={styles.calGrid}>
          {calendarCells.map((cell, i) => {
            if (!cell) return <div key={`e${i}`} />
            const hasEntry = !!cell.entry
            const circleStyle = hasEntry
              ? { background: accent, color: 'white' }
              : cell.isToday
              ? { border: `2px solid ${accent}`, color: accent }
              : {}
            return (
              <button
                key={cell.dateStr}
                className={styles.calCell}
                onClick={() => handleCellTap(cell)}
                style={{ opacity: cell.isWeekend && !hasEntry ? 0.45 : 1 }}
              >
                <div className={styles.calCircle} style={circleStyle}>
                  <span className={styles.calDayNum} style={hasEntry ? { fontSize: 10, lineHeight: 1 } : {}}>
                    {cell.day}
                  </span>
                  {hasEntry && (
                    <span className={styles.calHours}>{cell.entry.hours}h</span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Summary */}
      {totalHours > 0 && (
        <div className={styles.summaryCard}>
          <div className={styles.summaryRow}>
            <div className={styles.summaryBlock}>
              <span className={styles.summaryBig}>{totalHours}</span>
              <span className={styles.summaryUnit}>godz.</span>
            </div>
            {hourlyRate > 0 && (
              <>
                <div className={styles.summarySep} />
                <div className={styles.summaryBlock}>
                  <span className={styles.summaryBig} style={{ color: '#30d158' }}>{fmt(Math.round(totalEarned))}</span>
                  <span className={styles.summaryUnit}>zarobione</span>
                </div>
              </>
            )}
            <div className={styles.summarySep} />
            <div className={styles.summaryBlock}>
              <span className={styles.summaryBig}>{daysLogged}</span>
              <span className={styles.summaryUnit}>{daysLogged === 1 ? 'dzień' : 'dni'}</span>
            </div>
          </div>
          {hourlyRate > 0 && (
            <button className={appliedFlash ? styles.applyBtnDone : styles.applyBtn} onClick={handleApply}>
              {appliedFlash ? '✓ Zapisano jako wypłata' : 'Ustaw jako wypłatę miesiąca'}
            </button>
          )}
        </div>
      )}

      {/* Bulk month input */}
      <div className={styles.bulkSection}>
        <p className={styles.bulkTitle}>Wpisz godziny za cały miesiąc</p>
        <div className={styles.bulkRow}>
          <input
            className={styles.bulkInput}
            type="number"
            inputMode="decimal"
            placeholder="np. 168"
            value={monthHoursInput}
            onChange={e => setMonthHoursInput(e.target.value)}
          />
          <span className={styles.bulkUnit}>godz.</span>
          <button
            className={distributeFlash ? styles.bulkBtnDone : styles.bulkBtn}
            onClick={handleMonthDistribute}
          >
            {distributeFlash ? '✓ Gotowe' : 'Rozłóż'}
          </button>
        </div>
        <p className={styles.bulkHint}>
          {(() => {
            const total = parseFloat(monthHoursInput) || 0
            const count = workingDays.length
            const base = count > 0 ? Math.floor(total / count * 2) / 2 : 0
            const extra = count > 0 ? Math.round((total - base * count) * 2) : 0
            const perDayStr = base > 0
              ? extra > 0 ? `${base}–${base + 0.5}h/dzień` : `${base}h/dzień`
              : '—'
            const fmt2 = (d) => d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' })
            const rangeStr = isFreelance
              ? MONTH_NAMES[month]
              : `${fmt2(payPeriodForMonth.start)} – ${fmt2(payPeriodForMonth.end)}`
            return `${count} dni roboczych · ${rangeStr} · ${perDayStr}`
          })()}
        </p>
      </div>

      {/* FAB */}
      <button className={styles.fab} onClick={() => openAdd(isCurrentMonth ? todayStr : `${year}-${String(month + 1).padStart(2, '0')}-01`)}>+</button>

      {/* Rate modal */}
      {editingRate && (
        <div className={styles.modalBackdrop} onClick={() => setEditingRate(false)}>
          <div className={styles.modalSheet} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHandle} />
            <p className={styles.modalTitle}>Stawka godzinowa</p>
            <p className={styles.modalHint}>Wpisz ile zarabiasz za godzinę</p>
            <input
              className={styles.fieldInput}
              type="number"
              inputMode="decimal"
              value={rateInput}
              onChange={e => setRateInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleRateSave()}
              autoFocus
              placeholder="np. 35"
            />
            <div className={styles.modalActions}>
              <button className={styles.modalCancel} onClick={() => setEditingRate(false)}>Anuluj</button>
              <button className={styles.modalSave} onClick={handleRateSave}>Zapisz</button>
            </div>
          </div>
        </div>
      )}

      {/* Entry modal */}
      {showModal && (
        <div className={styles.modalBackdrop} onClick={() => setShowModal(false)}>
          <div className={styles.modalSheet} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHandle} />
            <p className={styles.modalTitle}>{editId ? 'Edytuj wpis' : 'Dodaj godziny'}</p>

            <label className={styles.fieldLabel}>Data</label>
            <input
              className={styles.fieldInput}
              type="date"
              value={entryDate}
              onChange={e => setEntryDate(e.target.value)}
            />

            <label className={styles.fieldLabel}>Godziny</label>
            <div className={styles.presetChips}>
              {HOUR_PRESETS.map(h => (
                <button
                  key={h}
                  className={entryHours === String(h) ? styles.presetChipActive : styles.presetChip}
                  onClick={() => setEntryHours(String(h))}
                >
                  {h}h
                </button>
              ))}
            </div>
            <input
              className={styles.fieldInput}
              type="number"
              inputMode="decimal"
              step="0.5"
              min="0.5"
              max="24"
              placeholder="lub wpisz ręcznie (np. 7.5)"
              value={entryHours}
              onChange={e => setEntryHours(e.target.value)}
              style={{ marginTop: 8 }}
            />

            <label className={styles.fieldLabel}>
              Notatka <span className={styles.fieldLabelOptional}>(opcjonalnie)</span>
            </label>
            <input
              className={styles.fieldInput}
              type="text"
              placeholder="np. nadgodziny, szkolenie..."
              value={entryNote}
              onChange={e => setEntryNote(e.target.value)}
            />

            <div className={styles.modalActions}>
              {editId && <button className={styles.modalDelete} onClick={() => setDeleteConfirmId(editId)}>Usuń</button>}
              <button className={styles.modalCancel} onClick={() => setShowModal(false)}>Anuluj</button>
              <button className={styles.modalSave} onClick={handleSave}>Zapisz</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {deleteConfirmId && (
        <div className={styles.modalBackdrop} onClick={() => setDeleteConfirmId(null)}>
          <div className={styles.modalSheet} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHandle} />
            <p className={styles.modalTitle}>Usunąć ten wpis?</p>
            <div className={styles.modalActions}>
              <button className={styles.modalCancel} onClick={() => setDeleteConfirmId(null)}>Anuluj</button>
              <button className={styles.modalDelete} onClick={() => handleDelete(deleteConfirmId)}>Usuń</button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
