import React from 'react'
import { useFormatCurrency } from '../hooks/useFormatCurrency.js'
import styles from './StreakWidget.module.css'

export default function StreakWidget({ streak, todaySpent, dailyBudget }) {
  const fmt = useFormatCurrency()

  const pct     = dailyBudget > 0 ? Math.min((todaySpent / dailyBudget) * 100, 100) : 0
  const over    = todaySpent > dailyBudget && dailyBudget > 0
  const warning = pct >= 80 && !over

  let statusText, statusColor
  if (over) {
    statusText = 'Dzisiaj przekroczyłeś limit — jutro zacznij od nowa'
    statusColor = '#ff453a'
  } else if (warning) {
    statusText = 'Prawie na granicy — uważaj do końca dnia!'
    statusColor = '#ff9f0a'
  } else if (streak.count === 0) {
    statusText = 'Zostań w budżecie — zacznij passera!'
    statusColor = 'var(--text-secondary)'
  } else {
    statusText = `${streak.count >= 7 ? '🏆 ' : ''}Tak trzymaj! Kolejny dzień w budżecie 💪`
    statusColor = '#30d158'
  }

  const barColor = over ? '#ff453a' : warning ? '#ff9f0a' : '#30d158'

  return (
    <div className={styles.widget}>
      <div className={styles.top}>
        <div className={styles.left}>
          <span className={`${styles.flame} ${over ? styles.flameDead : styles.flameAlive}`}>
            🔥
          </span>
          <div>
            <p className={styles.count}>{streak.count}</p>
            <p className={styles.countLabel}>dni z rzędu</p>
          </div>
        </div>
        {streak.longest > 0 && (
          <div className={styles.record}>
            <p className={styles.recordValue}>{streak.longest}</p>
            <p className={styles.recordLabel}>rekord</p>
          </div>
        )}
      </div>

      {dailyBudget > 0 && (
        <div className={styles.bottom}>
          <div className={styles.barLabels}>
            <span>Dziś: <strong>{fmt(todaySpent)}</strong></span>
            <span className={styles.barLimit}>limit {fmt(dailyBudget)}/dzień</span>
          </div>
          <div className={styles.barTrack}>
            <div
              className={styles.barFill}
              style={{ width: `${pct}%`, background: barColor }}
            />
          </div>
          <p className={styles.status} style={{ color: statusColor }}>{statusText}</p>
        </div>
      )}
    </div>
  )
}
