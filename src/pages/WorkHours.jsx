import React, { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import useStore from '../store/useStore.js'
import { useTranslation } from '../hooks/useTranslation.js'
import { useFormatCurrency } from '../hooks/useFormatCurrency.js'
import styles from './WorkHours.module.css'

export default function WorkHours() {
  const navigate = useNavigate()
  const t = useTranslation()
  const fmt = useFormatCurrency()
  const { profile, setProfile, workEntries, addWorkEntry, editWorkEntry, deleteWorkEntry, setMonthlySalary } = useStore()

  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth())

  const [showModal, setShowModal] = useState(false)
  const [editId, setEditId] = useState(null)
  const [entryDate, setEntryDate] = useState('')
  const [entryHours, setEntryHours] = useState('')
  const [entryNote, setEntryNote] = useState('')
  const [appliedFlash, setAppliedFlash] = useState(false)
  const [rateInput, setRateInput] = useState('')
  const [editingRate, setEditingRate] = useState(false)
  const [deleteConfirmId, setDeleteConfirmId] = useState(null)

  const monthEntries = useMemo(() =>
    (workEntries || []).filter((e) => {
      const d = new Date(e.date)
      return d.getFullYear() === year && d.getMonth() === month
    }).sort((a, b) => new Date(b.date) - new Date(a.date)),
    [workEntries, year, month]
  )

  const totalHours = useMemo(() =>
    monthEntries.reduce((sum, e) => sum + (Number(e.hours) || 0), 0),
    [monthEntries]
  )

  const hourlyRate = profile?.hourlyRate || 0
  const totalEarned = totalHours * hourlyRate

  const monthNames = ['Styczeń','Luty','Marzec','Kwiecień','Maj','Czerwiec','Lipiec','Sierpień','Wrzesień','Październik','Listopad','Grudzień']

  const prevMonth = () => {
    if (month === 0) { setYear(y => y - 1); setMonth(11) }
    else setMonth(m => m - 1)
  }
  const nextMonth = () => {
    const n = new Date(); if (year > n.getFullYear() || (year === n.getFullYear() && month >= n.getMonth())) return
    if (month === 11) { setYear(y => y + 1); setMonth(0) }
    else setMonth(m => m + 1)
  }

  const openAdd = () => {
    setEditId(null)
    setEntryDate(new Date().toISOString().slice(0, 10))
    setEntryHours('')
    setEntryNote('')
    setShowModal(true)
  }

  const openEdit = (entry) => {
    setEditId(entry.id)
    setEntryDate(entry.date.slice(0, 10))
    setEntryHours(String(entry.hours))
    setEntryNote(entry.note || '')
    setShowModal(true)
  }

  const handleSave = () => {
    const h = parseFloat(entryHours)
    if (!entryDate || isNaN(h) || h <= 0) return
    const data = { date: entryDate, hours: h, note: entryNote.trim() }
    if (editId) editWorkEntry(editId, data)
    else addWorkEntry(data)
    setShowModal(false)
  }

  const handleDelete = (id) => {
    deleteWorkEntry(id)
    setDeleteConfirmId(null)
    setShowModal(false)
  }

  const handleApply = () => {
    if (totalEarned <= 0) return
    setMonthlySalary(year, month + 1, Math.round(totalEarned))
    setAppliedFlash(true)
    setTimeout(() => setAppliedFlash(false), 2000)
  }

  const handleRateSave = () => {
    const r = parseFloat(rateInput)
    if (!isNaN(r) && r >= 0) setProfile({ hourlyRate: r })
    setEditingRate(false)
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <button className={styles.backBtn} onClick={() => navigate('/')}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M19 12H5M12 5l-7 7 7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
        <h1 className={styles.title}>{t.workHours.title}</h1>
      </div>

      {/* Hourly rate */}
      <div className={styles.rateCard}>
        <span className={styles.rateLabel}>{t.workHours.hourlyRate}</span>
        {editingRate ? (
          <div className={styles.rateEditRow}>
            <input
              className={styles.rateInput}
              type="number"
              inputMode="decimal"
              value={rateInput}
              onChange={e => setRateInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleRateSave()}
              autoFocus
              placeholder={t.workHours.hourlyRatePlaceholder}
            />
            <button className={styles.rateSaveBtn} onClick={handleRateSave}>{t.workHours.save}</button>
          </div>
        ) : (
          <button className={styles.rateValue} onClick={() => { setRateInput(String(hourlyRate || '')); setEditingRate(true) }}>
            {hourlyRate > 0 ? fmt(hourlyRate) + ' / godz.' : '— Ustaw stawkę'}
          </button>
        )}
      </div>

      {/* Month nav */}
      <div className={styles.monthNav}>
        <button className={styles.monthArrow} onClick={prevMonth}>‹</button>
        <span className={styles.monthLabel}>{monthNames[month]} {year}</span>
        <button className={styles.monthArrow} onClick={nextMonth}>›</button>
      </div>

      {/* Summary */}
      {totalHours > 0 && (
        <div className={styles.summaryCard}>
          <div className={styles.summaryRow}>
            <span className={styles.summaryLabel}>{t.workHours.totalHours}</span>
            <span className={styles.summaryValue}>{totalHours} {t.workHours.hoursWorked}</span>
          </div>
          {hourlyRate > 0 && (
            <div className={styles.summaryRow}>
              <span className={styles.summaryLabel}>{t.workHours.earned}</span>
              <span className={styles.summaryValueGreen}>{fmt(Math.round(totalEarned))}</span>
            </div>
          )}
          {hourlyRate > 0 && (
            <button
              className={appliedFlash ? styles.applyBtnDone : styles.applyBtn}
              onClick={handleApply}
            >
              {appliedFlash ? t.workHours.applySalaryDone : t.workHours.applySalary}
            </button>
          )}
        </div>
      )}

      {/* Entries */}
      <div className={styles.entriesList}>
        {monthEntries.length === 0 ? (
          <p className={styles.empty}>{t.workHours.noEntries}</p>
        ) : (
          monthEntries.map((entry) => (
            <div key={entry.id} className={styles.entryCard} onClick={() => openEdit(entry)}>
              <div className={styles.entryLeft}>
                <span className={styles.entryDate}>{new Date(entry.date).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' })}</span>
                {entry.note && <span className={styles.entryNote}>{entry.note}</span>}
              </div>
              <div className={styles.entryRight}>
                <span className={styles.entryHours}>{entry.hours} {t.workHours.hoursWorked}</span>
                {hourlyRate > 0 && <span className={styles.entryEarned}>{fmt(Math.round(entry.hours * hourlyRate))}</span>}
              </div>
            </div>
          ))
        )}
      </div>

      {/* FAB */}
      <button className={styles.fab} onClick={openAdd}>+</button>

      {/* Modal */}
      {showModal && (
        <div className={styles.modalBackdrop} onClick={() => setShowModal(false)}>
          <div className={styles.modalSheet} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHandle} />
            <p className={styles.modalTitle}>{editId ? t.workHours.editEntry : t.workHours.addEntry}</p>

            <label className={styles.fieldLabel}>{t.workHours.date}</label>
            <input
              className={styles.fieldInput}
              type="date"
              value={entryDate}
              onChange={e => setEntryDate(e.target.value)}
            />

            <label className={styles.fieldLabel}>{t.workHours.hours}</label>
            <input
              className={styles.fieldInput}
              type="number"
              inputMode="decimal"
              step="0.5"
              min="0.5"
              max="24"
              placeholder="8"
              value={entryHours}
              onChange={e => setEntryHours(e.target.value)}
            />

            <label className={styles.fieldLabel}>{t.workHours.note}</label>
            <input
              className={styles.fieldInput}
              type="text"
              placeholder={t.workHours.notePlaceholder}
              value={entryNote}
              onChange={e => setEntryNote(e.target.value)}
            />

            <div className={styles.modalActions}>
              {editId && (
                <button className={styles.modalDelete} onClick={() => setDeleteConfirmId(editId)}>{t.workHours.delete}</button>
              )}
              <button className={styles.modalCancel} onClick={() => setShowModal(false)}>{t.workHours.cancel}</button>
              <button className={styles.modalSave} onClick={handleSave}>{t.workHours.save}</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {deleteConfirmId && (
        <div className={styles.modalBackdrop} onClick={() => setDeleteConfirmId(null)}>
          <div className={styles.modalSheet} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHandle} />
            <p className={styles.modalTitle}>{t.workHours.deleteConfirm}</p>
            <div className={styles.modalActions}>
              <button className={styles.modalCancel} onClick={() => setDeleteConfirmId(null)}>{t.workHours.cancel}</button>
              <button className={styles.modalDelete} onClick={() => handleDelete(deleteConfirmId)}>{t.workHours.delete}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
