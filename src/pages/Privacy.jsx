import React from 'react'
import { useNavigate } from 'react-router-dom'
import useStore from '../store/useStore.js'
import { PRIVACY } from '../utils/legal.js'
import styles from './Settings.module.css'

export default function Privacy() {
  const navigate = useNavigate()
  const language = useStore((s) => s.settings?.language || 'pl')
  const policy = PRIVACY[language] || PRIVACY.pl

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <button className={styles.backBtn} onClick={() => navigate(-1)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M19 12H5M5 12l7 7M5 12l7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
        <h1 className={styles.title}>{policy.title}</h1>
        <div style={{ width: 36 }} />
      </div>

      <div className={styles.section}>
        <p className={styles.sectionLabel}>{policy.updated}</p>
        <div className={styles.group}>
          <div style={{ padding: '16px', lineHeight: 1.7, fontSize: 14, color: 'var(--text-secondary)' }}>
            {policy.sections.map(([title, text]) => (
              <React.Fragment key={title}>
                <p style={{ color: 'var(--text-primary)', fontWeight: 600, marginBottom: 6 }}>{title}</p>
                <p style={{ marginBottom: 18, overflowWrap: 'anywhere' }}>{text}</p>
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
