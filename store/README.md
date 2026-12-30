# Wydanie w App Store i Google Play

Teksty: `listing.md`. Zrzuty: `ios/` (6,9 cala, 1320 × 2868) i `google/` (1080 × 2160, ikona 512, grafika 1024 × 500).

Adresy do formularzy (działają po scaleniu do `main`):
- polityka prywatności: https://crasheroo.github.io/Lucent/privacy.html
- usuwanie konta: https://crasheroo.github.io/Lucent/delete-account.html

## Zanim zaczniesz
1. Uzupełnij `CONTROLLER_NAME` i `CONTACT_EMAIL` w `src/utils/legal.js`. Bez tego wydania się zatrzymają.
2. Załóż konto testowe dla recenzentów (e-mail i hasło) i dodaj kilka wydatków. Dane logowania wpisz tylko w formularzach sklepów, nigdy w repozytorium.
3. Pilnuj, żeby baza Supabase nie była wstrzymana w czasie recenzji. Darmowy projekt zasypia po tygodniu bez ruchu.

## Google Play
1. Załóż konto w Play Console (25 USD, jednorazowo). Nowe konto osobiste: 12 testerów w zamkniętym teście przez 14 dni.
2. Wygeneruj klucz i dodaj sekrety według sekcji *Android* w głównym README. To będzie klucz przesyłania (*upload key*); włącz Play App Signing.
3. Wypchnij tag, np. `v1.1.0`. Plik `lucent-1.1.0.aab` z zakładki Releases prześlij do Play Console.

### Odpowiedzi do formularzy
| Pytanie | Odpowiedź |
|---|---|
| Kategoria | Finanse |
| Reklamy | Nie |
| Dostęp do aplikacji | Większość działa bez logowania; do synchronizacji podaj konto testowe |
| Funkcje finansowe | Zarządzanie budżetem osobistym. Bez pożyczek, płatności, inwestycji i kryptowalut |
| Grupa docelowa | 18+ |
| Zbieranie danych | Tak, tylko po założeniu konta |
| Typy danych | Adres e-mail, imię, identyfikator użytkownika, inne informacje finansowe |
| Cel | Działanie aplikacji, zarządzanie kontem |
| Udostępnianie innym firmom | Zaznacz „inne informacje finansowe”, opcjonalnie: opisy transakcji do Google Gemini, tylko z własnym kluczem i za zgodą |
| Szyfrowanie w trakcie przesyłania | Tak |
| Użytkownik może usunąć dane | Tak, adres strony usuwania konta powyżej |

## App Store
1. Dołącz do Apple Developer Program (99 USD rocznie).
2. W App Store Connect utwórz aplikację: identyfikator `com.lucent.finance`, język polski, nazwa z `listing.md`.
3. Users and Access → Integrations → App Store Connect API: utwórz klucz z rolą Admin i dodaj sekrety w GitHubie:

| Sekret | Wartość |
|---|---|
| `APPSTORE_KEY_ID` | Key ID |
| `APPSTORE_ISSUER_ID` | Issuer ID |
| `APPSTORE_PRIVATE_KEY` | cała zawartość pliku `.p8` |
| `APPLE_TEAM_ID` | Team ID z zakładki Membership |

4. Actions → **iOS TestFlight** → Run workflow i podaj wersję. Build pojawi się w TestFlight, zainstaluj go na iPhonie.
5. Wypełnij stronę aplikacji i wyślij do recenzji.

### Odpowiedzi do formularzy
| Pytanie | Odpowiedź |
|---|---|
| Kategoria | Finance |
| App Privacy | Email Address, Name, User ID, Other Financial Info: powiązane z użytkownikiem, cel App Functionality, bez śledzenia |
| Szyfrowanie | Tylko standardowe HTTPS (ustawione w Info.plist) |
| Logowanie wymagane | Nie, konto jest opcjonalne. Podaj konto testowe |
| Status trader (DSA) | Zdecyduj sam. Przy działalności gospodarczej Apple pokazuje adres, telefon i e-mail |

### Notatka dla recenzenta (wklej do Review Notes)
> Lucent is a personal budget tracker in Polish. It works fully without an account; signing in is optional and only syncs data between devices. Native features: on-device receipt scanning (camera, works offline), daily local reminders, sharing a data export. To delete an account: Więcej → Ustawienia → Usuń konto. AI categorisation is off by default and works only if the user adds their own Google Gemini key and agrees to it. The app does not connect to banks or process payments.
