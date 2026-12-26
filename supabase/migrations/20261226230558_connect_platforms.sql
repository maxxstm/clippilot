-- Geführtes Verbinden (D-055): eigene Anbindungen an Instagram, TikTok und YouTube.

-- TikTok und Google liefern zusätzlich ein Refresh-Token
alter table public.social_tokens add column refresh_token text;

-- Trennen läuft über social-connect, damit das Konto auch beim Anbieter abgemeldet wird
revoke delete on public.social_accounts from authenticated;

-- Neue App-Schlüssel
alter table public.app_secrets drop constraint app_secrets_name_check;
alter table public.app_secrets add constraint app_secrets_name_check check (name in (
  'gemini_api_key', 'youtube_api_key', 'instagram_app_id', 'instagram_app_secret',
  'tiktok_client_key', 'tiktok_client_secret', 'apify_token', 'pexels_api_key',
  'google_client_id', 'google_client_secret'
));

create or replace function public.set_app_secret(secret_name text, secret_value text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing uuid;
  vault_name text := 'app:' || secret_name;
  v text := btrim(secret_value);
begin
  if not exists (select 1 from public.app_admins where user_id = auth.uid()) then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if secret_name not in ('gemini_api_key', 'youtube_api_key', 'instagram_app_id', 'instagram_app_secret',
                         'tiktok_client_key', 'tiktok_client_secret', 'apify_token', 'pexels_api_key',
                         'google_client_id', 'google_client_secret') then
    raise exception 'unknown_secret' using errcode = '22023';
  end if;
  if v is null or char_length(v) < 4 or char_length(v) > 500 then
    raise exception 'invalid_value' using errcode = '22023';
  end if;
  select id into existing from vault.secrets where name = vault_name;
  if existing is null then
    perform vault.create_secret(v, vault_name);
  else
    perform vault.update_secret(existing, v);
  end if;
  insert into public.app_secrets (name, hint, updated_at, updated_by)
  values (secret_name, right(v, 4), now(), auth.uid())
  on conflict (name) do update set hint = excluded.hint, updated_at = now(), updated_by = excluded.updated_by;
end;
$$;
