// Usuwa z opisów transakcji numery, które nie są potrzebne w budżecie:
// konta, karty, telefony, PESEL, NIP, numery referencyjne i adresy e-mail.
// Działa przed zapisem, więc te dane nie trafiają ani do pamięci telefonu, ani do chmury.

const HIDDEN_CHARS = /[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g
const EMAIL = /[^\s@<>;,]+@[^\s@<>;,]+\.[a-z]{2,}/gi
// 4111XXXXXXXX1234, 4111 11** **** 1234, **** 1234
const MASKED_CARD = /(?:\d[\d ]{0,7})?(?:[x*•][ -]?){4,}\d{0,4}/gi
// IBAN z literami w środku, np. GB29 NWBK 6016 1331 9268 19
const IBAN = /\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{4}){3,7}(?:[ -]?[A-Z0-9]{1,3})?\b/g
// 9 i więcej cyfr, także rozdzielonych spacją, myślnikiem lub ukośnikiem.
// Daty (8 cyfr) i numery sklepów zostają.
const LONG_NUMBER = /(?:\b[A-Z]{2}(?=\d{2}))?\+?\(?\d(?:[ \-/()]{0,2}\d){8,}/g

export function redactNumbers(text) {
  return (text || '')
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(HIDDEN_CHARS, '')
    .replace(EMAIL, ' ')
    .replace(MASKED_CARD, ' ')
    .replace(IBAN, (m) => ((m.match(/\d/g) || []).length >= 9 ? ' ' : m))
    .replace(LONG_NUMBER, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:;,.\-/]+|[\s:;,\-/]+$/g, '')
    .slice(0, 120)
}

// Kolumna z samymi numerami kont: nie jest ani kwotą, ani opisem
export function isOnlyNumber(text) {
  return /\d/.test(text || '') && redactNumbers(text) === ''
}
