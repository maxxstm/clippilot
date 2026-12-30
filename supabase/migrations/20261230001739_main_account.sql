-- Main-Account (D-104): jeder Nutzer mit verbundenen Konten hat genau eins als Hauptkonto. Gibt es nur eins, setzt
-- die Datenbank es selbst; bei mehreren wählt der Nutzer.
alter table public.profiles add column main_account_id uuid;
alter table public.profiles add constraint profiles_main_account_fk foreign key (main_account_id, user_id)
  references public.social_accounts (id, user_id) on delete set null (main_account_id);
grant update (main_account_id) on public.profiles to authenticated;

create function public.default_main_account() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := coalesce(new.user_id, old.user_id);
begin
  update public.profiles p
  set main_account_id = (select a.id from public.social_accounts a where a.user_id = uid and a.status = 'connected')
  where p.user_id = uid
    and p.main_account_id is null
    and (select count(*) from public.social_accounts a where a.user_id = uid and a.status = 'connected') = 1;
  return null;
end;
$$;
revoke execute on function public.default_main_account() from public, anon, authenticated;

create trigger social_accounts_default_main
  after insert or delete or update of status on public.social_accounts
  for each row execute function public.default_main_account();

-- Bestehende Nutzer mit genau einem verbundenen Konto
update public.profiles p
set main_account_id = a.id
from public.social_accounts a
where a.user_id = p.user_id and a.status = 'connected'
  and (select count(*) from public.social_accounts b where b.user_id = p.user_id and b.status = 'connected') = 1;
