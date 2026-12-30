// Zatrzymuje wydanie do sklepów, jeśli brakuje danych wymaganych przez Apple i Google.
import { CONTROLLER_NAME, CONTACT_EMAIL } from '../src/utils/legal.js'
const missing = []
if (!CONTROLLER_NAME) missing.push('CONTROLLER_NAME (imię i nazwisko lub nazwa firmy)')
if (!/^\S+@\S+\.\S+$/.test(CONTACT_EMAIL)) missing.push('CONTACT_EMAIL (adres do kontaktu)')
if (missing.length) {
  console.error(`::error::Uzupełnij src/utils/legal.js: ${missing.join(', ')}`)
  process.exit(1)
}
console.log('Dane do sklepów są kompletne')
