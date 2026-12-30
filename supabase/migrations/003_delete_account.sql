-- Lucent: usuwanie własnego konta z poziomu aplikacji (wymóg App Store i Google Play).
-- Usunięcie użytkownika kasuje też jego wiersz w user_data (on delete cascade).

create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;

-- Zalecenie Supabase: stała ścieżka wyszukiwania w funkcji wyzwalacza
alter function public.touch_updated_at() set search_path = '';
