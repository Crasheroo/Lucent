-- Lucent: synchronizacja godzin pracy i kalkulatora brutto/netto,
-- oraz usunięcie kluczy API Gemini zapisanych wcześniej w chmurze.
-- Bezpieczne do ponownego uruchomienia.

alter table public.user_data
  add column if not exists work_entries jsonb not null default '[]'::jsonb,
  add column if not exists tax_profile  jsonb not null default '{}'::jsonb;

update public.user_data
  set settings = settings - 'geminiApiKey'
  where settings ? 'geminiApiKey';
