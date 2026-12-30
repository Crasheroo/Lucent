// Tworzy publiczne strony wymagane przez sklepy: politykę prywatności i usuwanie konta.
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PRIVACY, CONTACT_EMAIL, WEB_URL } from '../src/utils/legal.js'

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public')
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const page = (title, body) => `<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lucent: ${esc(title)}</title>
<style>
:root { color-scheme: light dark; }
body { font: 17px/1.6 -apple-system, "Segoe UI", Roboto, sans-serif; max-width: 680px; margin: 0 auto; padding: 32px 20px 64px; }
h1 { font-size: 30px; line-height: 1.2; } h2 { font-size: 19px; margin: 28px 0 6px; } p, li { margin: 6px 0; }
hr { margin: 48px 0; border: 0; border-top: 1px solid #8886; } .muted { opacity: .7; } a { color: #0a84ff; }
</style>
</head>
<body>
${body}
</body>
</html>
`
const policy = (lang) => {
  const { title, updated, sections } = PRIVACY[lang]
  return `<section lang="${lang}">\n<h1>Lucent: ${esc(title)}</h1>\n<p class="muted">${esc(updated)}</p>\n` +
    sections.map(([h, p]) => `<h2>${esc(h)}</h2>\n<p>${esc(p)}</p>`).join('\n') + '\n</section>'
}
writeFileSync(join(out, 'privacy.html'), page(PRIVACY.pl.title, `${policy('pl')}\n<hr>\n${policy('en')}`))

const mail = CONTACT_EMAIL ? `<p>Nie możesz się zalogować? Napisz z adresu przypisanego do konta: <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>` : ''
const mailEn = CONTACT_EMAIL ? `<p>Cannot sign in? Write from the email address of the account: <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>` : ''
writeFileSync(join(out, 'delete-account.html'), page('Usuwanie konta', `<section lang="pl">
<h1>Lucent: usuwanie konta i danych</h1>
<p>W aplikacji lub <a href="${WEB_URL}/settings">w wersji web</a>, bez instalowania:</p>
<ol><li>Zaloguj się w Ustawieniach.</li><li>Wybierz <strong>Usuń konto</strong>.</li><li>Potwierdź.</li></ol>
<p>Od razu i na stałe usuwamy konto, adres e-mail i wszystkie dane finansowe zapisane w chmurze. Aplikacja czyści też dane na tym urządzeniu. Kopie techniczne dostawcy bazy mogą istnieć jeszcze przez krótki czas.</p>
<p>Chcesz usunąć tylko wydatki i zachować konto? Użyj <strong>Wyczyść wszystkie wydatki</strong>.</p>
${mail}</section>
<hr>
<section lang="en">
<h1>Lucent: deleting your account and data</h1>
<p>In the app or <a href="${WEB_URL}/settings">on the web</a>, without installing anything:</p>
<ol><li>Sign in under Settings (Ustawienia).</li><li>Choose <strong>Delete account</strong> (Usuń konto).</li><li>Confirm.</li></ol>
<p>The account, email address and all financial data stored in the cloud are deleted immediately and permanently. The app also clears the data on that device. The database provider's technical backups may persist for a short time.</p>
<p>To delete only expenses and keep the account, use <strong>Clear all expenses</strong> (Wyczyść wszystkie wydatki).</p>
${mailEn}</section>`))
console.log('Strony: public/privacy.html, public/delete-account.html')
