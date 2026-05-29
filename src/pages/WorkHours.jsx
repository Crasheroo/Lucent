import React, { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import useStore from '../store/useStore.js'
import { useFormatCurrency } from '../hooks/useFormatCurrency.js'
import styles from './WorkHours.module.css'

const MONTH_NAMES  = ['Styczeń','Luty','Marzec','Kwiecień','Maj','Czerwiec','Lipiec','Sierpień','Wrzesień','Październik','Listopad','Grudzień']
const DAY_SHORT    = ['Nd','Pon','Wt','Śr','Czw','Pt','Sob']
const HOUR_PRESETS = [4, 6, 7, 8, 10, 12]

export default function WorkHours() {
  const navigate = useNavigate()
  const fmt = useFormatCurrency()
  const { profile, setProfile, workEntries, addWorkEntry, editWorkEntry, deleteWorkEntry, setMonthlySalary } = useStore()

  const now = new Date()
  const todayStr = now.toISOString().slice(0, 10)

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
  const todayEntry = isCurrentMonth ? monthEntries.find(e => e.date.slice(0, 10) === todayStr) : null

  // Week strip — Mon–Sun containing today (or first week of viewed month)
  const weekStrip = useMemo(() => {
    const base = isCurrentMonth ? new Date() : new Date(year, month, 1)
    const dow = base.getDay()
    const monday = new Date(base)
    monday.setDate(base.getDate() - (dow === 0 ? 6 : dow - 1))
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday)
      d.setDate(monday.getDate() + i)
      const dStr = d.toISOString().slice(0, 10)
      const entry = (workEntries || []).find(e => e.date.slice(0, 10) === dStr)
      return { label: DAY_SHORT[d.getDay()], dayNum: d.getDate(), str: dStr, entry, isToday: dStr === todayStr, inMonth: d.getMonth() === month }
    })
  }, [workEntries, year, month, isCurrentMonth, todayStr])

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

  const quickAdd = (hours) => addWorkEntry({ date: todayStr, hours, note: '' })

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
        <button className={styles.monthArrow} onClick={nextMonth} style={{ opacity: isNextDisabled ? 0.25 : 1, pointerEvents: isNextDisabled ? 'none' : 'auto' }}>›</button>
      </div>

      {/* Week strip */}
      <div className={styles.weekStrip}>
        {weekStrip.map(day => (
          <button
            key={day.str}
            className={styles.weekDay}
            onClick={() => day.entry ? openEdit(day.entry) : openAdd(day.str)}
          >
            <span className={styles.weekDayName} style={{ opacity: day.inMonth ? 1 : 0.35 }}>{day.label}</span>
            <div
              className={styles.weekDayCircle}
              style={
                day.entry
                  ? { background: 'var(--accent-blue)', color: 'white', fontSize: day.entry.hours >= 10 ? 10 : 12 }
                  : day.isToday
                  ? { border: '2px solid var(--accent-blue)', color: 'var(--accent-blue)' }
                  : { opacity: day.inMonth ? 1 : 0.3 }
              }
            >
              {day.entry ? `${day.entry.hours}h` : day.dayNum}
            </div>
          </button>
        ))}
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

      {/* Today quick-add */}
      {isCurrentMonth && !todayEntry && (
        <div className={styles.todayCard}>
          <p className={styles.todayLabel}>Dziś — {DAY_SHORT[now.getDay()]}, {now.getDate()} {MONTH_NAMES[month]}</p>
          <div className={styles.quickHours}>
            {HOUR_PRESETS.map(h => (
              <button key={h} className={styles.quickChip} onClick={() => quickAdd(h)}>{h}h</button>
            ))}
            <button className={styles.quickChipOther} onClick={() => openAdd()}>inne</button>
          </div>
        </div>
      )}

      {/* Entries */}
      <div className={styles.entriesList}>
        {monthEntries.length === 0 ? (
          <p className={styles.empty}>Brak wpisów — użyj chipów powyżej lub ＋ aby dodać</p>
        ) : (
          monthEntries.map(entry => {
            const d = new Date(entry.date)
            const isToday = entry.date.slice(0, 10) === todayStr
            return (
              <div key={entry.id} className={styles.entryCard} onClick={() => openEdit(entry)}>
                <div className={styles.entryLeft}>
                  <span className={styles.entryDow}>{DAY_SHORT[d.getDay()]}</span>
                  <div>
                    <p className={styles.entryDate}>
                      {d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' })}
                      {isToday && <span className={styles.entryToday}> · Dziś</span>}
                    </p>
                    {entry.note && <p className={styles.entryNote}>{entry.note}</p>}
                  </div>
                </div>
                <div className={styles.entryRight}>
                  <span className={styles.entryHours}>{entry.hours}h</span>
                  {hourlyRate > 0 && <span className={styles.entryEarned}>{fmt(Math.round(entry.hours * hourlyRate))}</span>}
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* FAB — only when today already has an entry, or viewing past month */}
      {(!isCurrentMonth || todayEntry) && (
        <button className={styles.fab} onClick={() => openAdd()}>+</button>
      )}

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
