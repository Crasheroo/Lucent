// Daty w czasie lokalnym. toISOString() liczy w UTC, więc tuż po północy w Polsce
// zwraca jeszcze wczorajszy dzień.

export function localDateStr(value = new Date()) {
  const d = value instanceof Date ? value : new Date(value)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// 'RRRR-MM-DD' z pola daty → ISO w południe czasu lokalnego (bezpieczne przy zmianie czasu)
export function dateInputToISO(str) {
  const [y, m, d] = str.split('-').map(Number)
  return new Date(y, m - 1, d, 12).toISOString()
}
