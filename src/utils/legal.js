// Dane kontaktowe w polityce prywatności i na stronie usuwania konta.
// App Store i Google Play wymagają obu przed publikacją (pilnuje tego scripts/check-store-ready.mjs).
export const CONTROLLER_NAME = 'Paweł Zalewski'
export const CONTACT_EMAIL = 'Pawelzal43@gmail.com'

export const WEB_URL = 'https://crasheroo.github.io/Lucent'

const contactPl = CONTACT_EMAIL || 'strona projektu: github.com/Crasheroo/Lucent'
const contactEn = CONTACT_EMAIL || 'project page: github.com/Crasheroo/Lucent'

export const PRIVACY_UPDATED = '2026-12-30'

export const PRIVACY = {
  pl: {
    title: 'Polityka prywatności',
    updated: `Ostatnia aktualizacja: ${PRIVACY_UPDATED}`,
    sections: [
      ['Kto odpowiada za dane', `Administratorem danych jest ${CONTROLLER_NAME || 'twórca aplikacji Lucent'}. Kontakt: ${contactPl}.`],
      ['Jakie dane przetwarzamy', 'Dane, które sam wpisujesz: wydatki, przychody, budżety, cele, stałe płatności, godziny pracy, wynagrodzenie, imię i ustawienia. Jeśli założysz konto, także adres e-mail. Przy logowaniu przez Google w wersji web również nazwę i zdjęcie profilu. Nie zbieramy lokalizacji ani kontaktów, nie używamy reklam ani narzędzi śledzących.'],
      ['Gdzie są dane', 'Bez konta wszystko zostaje na Twoim urządzeniu. Po zalogowaniu dane są synchronizowane przez szyfrowane połączenie z bazą Supabase w Unii Europejskiej (Frankfurt). Dostęp do wiersza z danymi ma tylko zalogowany właściciel konta.'],
      ['Paragony i wyciągi', 'Zdjęcia paragonów i pliki CSV są przetwarzane na urządzeniu. Nie wysyłamy ich na serwer i nie zapisujemy.'],
      ['Kategoryzacja AI (opcjonalna, tylko wersja web)', 'Zwykłe rozpoznawanie sklepów działa na urządzeniu. AI włącza się tylko wtedy, gdy dodasz własny klucz Google Gemini i wyrazisz zgodę. Wtedy opisy transakcji bez kategorii są przy imporcie wysyłane do Google. Klucz pozostaje na Twoim urządzeniu. Zgodę cofasz, usuwając klucz w Ustawieniach.'],
      ['Komu przekazujemy dane', 'Danych nie sprzedajemy. Korzystamy z dostawców: Supabase (konto i synchronizacja), GitHub (hosting wersji web) oraz Google (tylko w wersji web: logowanie Google i opcjonalna kategoryzacja AI).'],
      ['Podstawa i czas przechowywania', 'Dane konta przetwarzamy, żeby świadczyć usługę synchronizacji, a dane dla Gemini na podstawie Twojej zgody. Przechowujemy je do czasu usunięcia konta. Kopie techniczne dostawcy mogą istnieć jeszcze przez krótki czas.'],
      ['Usunięcie konta i danych', `Ustawienia → Usuń konto. Konto i dane w chmurze są usuwane od razu i na stałe. Instrukcja: ${WEB_URL}/delete-account.html`],
      ['Twoje prawa', 'Masz prawo do dostępu do danych, ich poprawienia, usunięcia, ograniczenia przetwarzania, sprzeciwu i przeniesienia. Dane pobierzesz w Ustawieniach → Eksportuj dane. Możesz też złożyć skargę do Prezesa Urzędu Ochrony Danych Osobowych.'],
    ],
  },
  en: {
    title: 'Privacy policy',
    updated: `Last updated: ${PRIVACY_UPDATED}`,
    sections: [
      ['Who is responsible', `The data controller is ${CONTROLLER_NAME || 'the developer of Lucent'}. Contact: ${contactEn}.`],
      ['What data we process', 'Data you enter yourself: expenses, income, budgets, goals, recurring payments, work hours, salary, first name and settings. If you create an account, also your email address. When signing in with Google on the web, your profile name and picture too. We do not collect location or contacts, and we use no ads or trackers.'],
      ['Where the data is', 'Without an account everything stays on your device. After signing in, data is synced over an encrypted connection to a Supabase database in the European Union (Frankfurt). Only the signed-in account owner can access their data row.'],
      ['Receipts and statements', 'Receipt photos and CSV files are processed on the device. We do not upload or store them.'],
      ['AI categorisation (optional, web only)', 'Standard shop recognition runs on the device. AI is used only if you add your own Google Gemini key and give consent. Descriptions of uncategorised transactions are then sent to Google during import. The key stays on your device. Withdraw consent by removing the key in Settings.'],
      ['Who receives data', 'We do not sell data. We use these providers: Supabase (account and sync), GitHub (web hosting) and Google (web only: Google sign-in and optional AI categorisation).'],
      ['Legal basis and retention', 'We process account data to provide the sync service, and data for Gemini based on your consent. We keep it until you delete your account. Provider technical backups may persist for a short time.'],
      ['Deleting your account and data', `Settings → Delete account. The account and cloud data are deleted immediately and permanently. Instructions: ${WEB_URL}/delete-account.html`],
      ['Your rights', 'You have the right to access, correct, delete, restrict, object to and transfer your data. Download it in Settings → Export data. You may also lodge a complaint with your data protection authority.'],
    ],
  },
}
