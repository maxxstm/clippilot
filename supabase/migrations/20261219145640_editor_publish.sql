-- Phase 3–5: Editor (Rendern im Browser), Posten, Post-Log.
-- Rohclips bleiben auf dem Gerät; hochgeladen wird nur das fertige Video (D-034).

-- ---------------------------------------------------------------------------
-- projects: fertiges Video + Caption
-- ---------------------------------------------------------------------------
alter table public.projects
  add column output_path text check (char_length(output_path) <= 500),
  add column caption text not null default '' check (char_length(caption) <= 2200),
  add column rendered_at timestamptz;

-- ---------------------------------------------------------------------------
-- render_jobs: Engine; Browser-Jobs darf der Nutzer selbst fortschreiben
-- ---------------------------------------------------------------------------
alter table public.render_jobs
  add column engine text not null default 'browser' check (engine in ('browser', 'server'));

grant update (status, progress, output_path, error) on public.render_jobs to authenticated;
create policy "render_jobs_update_own_browser" on public.render_jobs
  for update to authenticated
  using (user_id = (select auth.uid()) and engine = 'browser')
  with check (user_id = (select auth.uid()) and engine = 'browser');

-- ---------------------------------------------------------------------------
-- posts: Link zum Beitrag, Video, Veröffentlichungsweg
-- ---------------------------------------------------------------------------
alter table public.posts
  add column permalink text check (permalink ~* '^https://'),
  add column video_path text check (char_length(video_path) <= 500),
  add column method text not null default 'share' check (method in ('api', 'share')),
  add column container_id text check (char_length(container_id) <= 100);

-- API-Posts legt und schreibt nur der Server (service_role)
drop policy "posts_insert_own_human" on public.posts;
create policy "posts_insert_own_human" on public.posts
  for insert to authenticated
  with check (user_id = (select auth.uid()) and source = 'human' and agent_id is null and method = 'share');
drop policy "posts_update_own_human" on public.posts;
create policy "posts_update_own_human" on public.posts
  for update to authenticated
  using (user_id = (select auth.uid()) and source = 'human' and method = 'share')
  with check (user_id = (select auth.uid()) and source = 'human' and agent_id is null and method = 'share');

-- ---------------------------------------------------------------------------
-- social_accounts: Nutzer dürfen nur lesen und trennen; Verbinden läuft über OAuth (service_role)
-- ---------------------------------------------------------------------------
revoke insert, update on public.social_accounts from authenticated;
drop policy "social_accounts_insert_own" on public.social_accounts;
drop policy "social_accounts_update_own" on public.social_accounts;

-- Tokens getrennt und nur für service_role (keine Grants, RLS ohne Policies)
create table public.social_tokens (
  social_account_id uuid primary key references public.social_accounts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  access_token text not null,
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.social_tokens enable row level security;
revoke all on public.social_tokens from anon, authenticated;
create trigger social_tokens_set_updated_at
  before update on public.social_tokens
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Storage: fertige Videos, privat, Ordner = user_id
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('renders', 'renders', false, 52428800, array['video/mp4'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "renders_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'renders' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "renders_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'renders' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "renders_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'renders' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'renders' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "renders_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'renders' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- App-Schlüssel (Gemini, YouTube, Instagram, TikTok) in der App pflegbar (D-035)
-- Werte liegen verschlüsselt im Supabase Vault; Clients sehen nur Metadaten.
-- ---------------------------------------------------------------------------
create table public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;
grant select on public.app_admins to authenticated;
create policy "app_admins_select_own" on public.app_admins
  for select to authenticated using (user_id = (select auth.uid()));

-- Bootstrap: der erste registrierte Nutzer wird Admin (danach nur per SQL)
create or replace function public.handle_first_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.app_admins) then
    insert into public.app_admins (user_id) values (new.id);
  end if;
  return new;
end;
$$;
revoke execute on function public.handle_first_admin() from public, anon, authenticated;
create trigger on_auth_user_created_admin
  after insert on auth.users
  for each row execute function public.handle_first_admin();
-- Bereits vorhandene Nutzer: der älteste wird Admin
insert into public.app_admins (user_id)
  select id from auth.users order by created_at limit 1
  on conflict do nothing;

create table public.app_secrets (
  name text primary key check (name in (
    'gemini_api_key', 'youtube_api_key', 'instagram_app_id', 'instagram_app_secret',
    'tiktok_client_key', 'tiktok_client_secret'
  )),
  hint text not null check (char_length(hint) <= 8),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;
grant select on public.app_secrets to authenticated;
create policy "app_secrets_select_admin" on public.app_secrets
  for select to authenticated
  using (exists (select 1 from public.app_admins a where a.user_id = (select auth.uid())));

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
                         'tiktok_client_key', 'tiktok_client_secret') then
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

create or replace function public.delete_app_secret(secret_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.app_admins where user_id = auth.uid()) then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  delete from vault.secrets where name = 'app:' || secret_name;
  delete from public.app_secrets where name = secret_name;
end;
$$;

-- Nur für Edge Functions (service_role)
create or replace function public.get_app_secret(secret_name text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'app:' || secret_name;
$$;

revoke execute on function public.set_app_secret(text, text) from public, anon;
revoke execute on function public.delete_app_secret(text) from public, anon;
revoke execute on function public.get_app_secret(text) from public, anon, authenticated;
grant execute on function public.set_app_secret(text, text) to authenticated;
grant execute on function public.delete_app_secret(text) to authenticated;
grant execute on function public.get_app_secret(text) to service_role;
