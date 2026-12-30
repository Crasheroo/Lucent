import { describe, it, expect } from 'vitest'
import { localDateStr, dateInputToISO } from './dates.js'

describe('daty lokalne', () => {
  it('pół godziny po północy to już nowy dzień', () => {
    expect(localDateStr(new Date(2026, 11, 1, 0, 30))).toBe('2026-12-01')
  })
  it('data z formularza wraca bez przesunięcia', () => {
    for (const day of ['2026-01-01', '2026-03-29', '2026-10-25', '2026-12-31']) {
      expect(localDateStr(dateInputToISO(day))).toBe(day)
    }
  })
})
