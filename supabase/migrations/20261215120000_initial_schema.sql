-- ClipPilot – Startschema (Phase 1)
-- Alle Tabellen tragen user_id und haben Row Level Security.
-- Statuswerte sind text + CHECK statt Postgres-Enums, damit spätere Erweiterungen
-- ohne ALTER TYPE auskommen (siehe docs/DECISIONS.md, D-007).

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Hilfsfunktionen
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  niche text check (char_length(niche) <= 120),
  audience_description text check (char_length(audience_description) <= 1000),
  audience_age_min smallint check (audience_age_min between 13 and 100),
  audience_age_max smallint check (audience_age_max between 13 and 100),
  audience_interests text[] not null default '{}',
  audience_pain_points text[] not null default '{}',
  tone text check (char_length(tone) <= 120),
  platforms text[] not null default '{}'
    check (platforms <@ array['instagram', 'tiktok', 'youtube', 'facebook', 'linkedin', 'x']::text[]),
  posting_frequency_per_week smallint check (posting_frequency_per_week between 0 and 50),
  language text not null default 'de' check (language in ('de', 'en')),
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_age_range check (
    audience_age_min is null or audience_age_max is null or audience_age_min <= audience_age_max
  )
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Profil automatisch bei Registrierung anlegen.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- viral_references (kuratierte Quelle pro Nische)
-- user_id NULL = globaler, kuratierter Eintrag (nur per service_role pflegbar)
-- ---------------------------------------------------------------------------
create table public.viral_references (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  niche text not null check (char_length(niche) between 1 and 120),
  url text not null check (url ~* '^https://'),
  platform text not null check (platform in ('instagram', 'tiktok', 'youtube')),
  creator_handle text check (char_length(creator_handle) <= 100),
  notes text check (char_length(notes) <= 1000),
  added_at timestamptz not null default now()
);
create index viral_references_niche_idx on public.viral_references (niche);
create index viral_references_user_id_idx on public.viral_references (user_id);

-- ---------------------------------------------------------------------------
-- daily_ideas
-- ---------------------------------------------------------------------------
create table public.daily_ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  idea_date date not null,
  position smallint not null check (position between 1 and 3),
  title text not null check (char_length(title) between 1 and 200),
  hook text not null default '',
  script text not null default '',
  shot_list jsonb not null default '[]'::jsonb check (jsonb_typeof(shot_list) = 'array'),
  environment text not null default '',
  caption text not null default '',
  hashtags text[] not null default '{}',
  platforms text[] not null default '{}'
    check (platforms <@ array['instagram', 'tiktok', 'youtube', 'facebook', 'linkedin', 'x']::text[]),
  best_time text,
  status text not null default 'new' check (status in ('new', 'accepted', 'dismissed', 'produced')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- max. 3 Ideen pro Nutzer und Tag
  unique (user_id, idea_date, position),
  unique (id, user_id)
);
create index daily_ideas_user_date_idx on public.daily_ideas (user_id, idea_date desc);
create trigger daily_ideas_set_updated_at
  before update on public.daily_ideas
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- idea_references (1–3 Beispiel-Links pro Idee)
-- ---------------------------------------------------------------------------
create table public.idea_references (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  idea_id uuid not null,
  url text not null check (url ~* '^https://'),
  platform text not null check (platform in ('instagram', 'tiktok', 'youtube')),
  creator_handle text check (char_length(creator_handle) <= 100),
  why_it_works text check (char_length(why_it_works) <= 1000),
  created_at timestamptz not null default now(),
  -- zusammengesetzter FK: Referenz kann nur an eigene Ideen hängen
  foreign key (idea_id, user_id) references public.daily_ideas (id, user_id) on delete cascade
);
create index idea_references_idea_idx on public.idea_references (idea_id);
create index idea_references_user_idx on public.idea_references (user_id);

-- ---------------------------------------------------------------------------
-- media_assets (Rohclips)
-- ---------------------------------------------------------------------------
create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  storage_path text not null check (char_length(storage_path) between 1 and 500),
  duration_seconds numeric(10, 3) check (duration_seconds >= 0),
  size_bytes bigint check (size_bytes >= 0),
  kind text not null default 'video' check (kind in ('video', 'audio', 'image')),
  created_at timestamptz not null default now(),
  unique (user_id, storage_path)
);
create index media_assets_user_idx on public.media_assets (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- projects
-- ---------------------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  idea_id uuid,
  title text not null default '' check (char_length(title) <= 200),
  asset_ids uuid[] not null default '{}',
  status text not null default 'draft' check (status in ('draft', 'rendering', 'ready', 'failed', 'archived')),
  timeline_json jsonb not null default '{}'::jsonb check (jsonb_typeof(timeline_json) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (idea_id, user_id) references public.daily_ideas (id, user_id) on delete set null (idea_id)
);
create index projects_user_idx on public.projects (user_id, created_at desc);
create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- render_jobs (Queue für den FFmpeg-Worker)
-- ---------------------------------------------------------------------------
create table public.render_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid not null,
  status text not null default 'queued' check (status in ('queued', 'processing', 'done', 'failed', 'cancelled')),
  progress smallint not null default 0 check (progress between 0 and 100),
  output_path text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade
);
create index render_jobs_queue_idx on public.render_jobs (status, created_at) where status = 'queued';
create index render_jobs_user_idx on public.render_jobs (user_id, created_at desc);
create trigger render_jobs_set_updated_at
  before update on public.render_jobs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- social_accounts
-- ---------------------------------------------------------------------------
create table public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('instagram', 'tiktok', 'youtube', 'facebook', 'linkedin', 'x')),
  provider text not null check (char_length(provider) between 1 and 60),
  external_profile_id text,
  display_name text,
  status text not null default 'connected' check (status in ('connected', 'expired', 'revoked', 'error')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, platform, provider, external_profile_id)
);
create trigger social_accounts_set_updated_at
  before update on public.social_accounts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- api_keys (für Hermes-Agents) – nur Hash wird gespeichert
-- ---------------------------------------------------------------------------
create table public.api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  key_prefix text not null check (char_length(key_prefix) between 4 and 16),
  -- SHA-256 als Hex; der Klartext-Key wird nie gespeichert
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  scopes text[] not null default '{}'
    check (scopes <@ array['footage:read', 'projects:write', 'renders:write', 'posts:write', 'posts:read', 'ideas:read']::text[]),
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index api_keys_user_idx on public.api_keys (user_id);

-- ---------------------------------------------------------------------------
-- posts (Tracking)
-- ---------------------------------------------------------------------------
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid,
  platform text not null check (platform in ('instagram', 'tiktok', 'youtube', 'facebook', 'linkedin', 'x')),
  scheduled_at timestamptz,
  published_at timestamptz,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'published', 'failed')),
  external_post_id text,
  caption text not null default '' check (char_length(caption) <= 5000),
  source text not null default 'human' check (source in ('human', 'agent')),
  agent_id uuid,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete set null (project_id),
  foreign key (agent_id, user_id) references public.api_keys (id, user_id) on delete set null (agent_id),
  constraint posts_agent_source check (source = 'agent' or agent_id is null)
);
create index posts_user_idx on public.posts (user_id, created_at desc);
create index posts_user_status_idx on public.posts (user_id, status);
create trigger posts_set_updated_at
  before update on public.posts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- agent_runs (Audit-Log, nur lesbar für Nutzer, schreibbar nur per service_role)
-- ---------------------------------------------------------------------------
create table public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  api_key_id uuid,
  action text not null check (char_length(action) between 1 and 100),
  payload jsonb,
  result jsonb,
  created_at timestamptz not null default now(),
  foreign key (api_key_id, user_id) references public.api_keys (id, user_id) on delete set null (api_key_id)
);
create index agent_runs_user_idx on public.agent_runs (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.viral_references enable row level security;
alter table public.daily_ideas enable row level security;
alter table public.idea_references enable row level security;
alter table public.media_assets enable row level security;
alter table public.projects enable row level security;
alter table public.render_jobs enable row level security;
alter table public.social_accounts enable row level security;
alter table public.api_keys enable row level security;
alter table public.posts enable row level security;
alter table public.agent_runs enable row level security;

-- Explizite Grants statt Default-Freigaben: anon bekommt nichts.
revoke all on all tables in schema public from anon, authenticated;

-- profiles: eigenes Profil lesen und ändern (Anlage per Trigger)
grant select, update on public.profiles to authenticated;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- viral_references: globale (user_id null) + eigene lesen, nur eigene schreiben
grant select, insert, update, delete on public.viral_references to authenticated;
create policy "viral_references_select" on public.viral_references
  for select to authenticated using (user_id is null or user_id = (select auth.uid()));
create policy "viral_references_insert_own" on public.viral_references
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "viral_references_update_own" on public.viral_references
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "viral_references_delete_own" on public.viral_references
  for delete to authenticated using (user_id = (select auth.uid()));

-- Standard-CRUD auf eigene Zeilen
do $$
declare
  t text;
begin
  foreach t in array array['daily_ideas', 'idea_references', 'media_assets', 'projects', 'social_accounts']
  loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))',
      t || '_select_own', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))',
      t || '_insert_own', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_update_own', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))',
      t || '_delete_own', t);
  end loop;
end;
$$;

-- posts: Nutzer dürfen nur menschliche Posts anlegen/ändern; Agent-Posts schreibt die Hermes-API (service_role)
grant select, insert, update, delete on public.posts to authenticated;
create policy "posts_select_own" on public.posts
  for select to authenticated using (user_id = (select auth.uid()));
create policy "posts_insert_own_human" on public.posts
  for insert to authenticated
  with check (user_id = (select auth.uid()) and source = 'human' and agent_id is null);
create policy "posts_update_own_human" on public.posts
  for update to authenticated
  using (user_id = (select auth.uid()) and source = 'human')
  with check (user_id = (select auth.uid()) and source = 'human' and agent_id is null);
create policy "posts_delete_own" on public.posts
  for delete to authenticated using (user_id = (select auth.uid()));

-- render_jobs: lesen und neue Jobs einreihen; Status-Updates nur durch den Worker (service_role)
grant select, insert on public.render_jobs to authenticated;
create policy "render_jobs_select_own" on public.render_jobs
  for select to authenticated using (user_id = (select auth.uid()));
create policy "render_jobs_insert_own" on public.render_jobs
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'queued' and progress = 0 and output_path is null and error is null
  );

-- api_keys: lesen, anlegen (nur Hash), widerrufen; key_hash ist nicht änderbar
grant select, insert, delete on public.api_keys to authenticated;
grant update (name, revoked_at) on public.api_keys to authenticated;
create policy "api_keys_select_own" on public.api_keys
  for select to authenticated using (user_id = (select auth.uid()));
create policy "api_keys_insert_own" on public.api_keys
  for insert to authenticated
  with check (user_id = (select auth.uid()) and revoked_at is null and last_used_at is null);
create policy "api_keys_update_own" on public.api_keys
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "api_keys_delete_own" on public.api_keys
  for delete to authenticated using (user_id = (select auth.uid()));

-- agent_runs: nur lesen; Schreiben ausschließlich durch Edge Functions (service_role)
grant select on public.agent_runs to authenticated;
create policy "agent_runs_select_own" on public.agent_runs
  for select to authenticated using (user_id = (select auth.uid()));

-- Spalte key_hash nie an Clients ausliefern
revoke select on public.api_keys from authenticated;
grant select (id, user_id, name, key_prefix, scopes, last_used_at, revoked_at, created_at)
  on public.api_keys to authenticated;
