-- Neuer Plan (Max, 2026-12-16):
-- - Mehrere Marken pro Nutzer: Nische/Zielgruppe/Plattformen wandern von profiles nach brands (D-039)
-- - Tarif-Grundgerüst: plans + profiles.plan, Limits werden serverseitig geprüft, Bezahlung bleibt aus (D-040)
-- - Eigene Ideen: daily_ideas.source = 'custom', ohne feste Position

-- ---------------------------------------------------------------------------
-- plans
-- ---------------------------------------------------------------------------
create table public.plans (
  id text primary key check (id ~ '^[a-z_]{2,30}$'),
  name text not null check (char_length(name) between 1 and 60),
  -- z. B. {"brands": 1, "custom_ideas_per_day": 3, "agent_keys": 1}
  limits jsonb not null default '{}'::jsonb check (jsonb_typeof(limits) = 'object'),
  sort smallint not null default 0
);
alter table public.plans enable row level security;
grant select on public.plans to authenticated;
create policy "plans_select_all" on public.plans for select to authenticated using (true);

insert into public.plans (id, name, limits, sort) values
  ('free', 'Free', '{"brands": 1, "custom_ideas_per_day": 3, "agent_keys": 1}', 0),
  ('pro', 'Pro', '{"brands": 3, "custom_ideas_per_day": 20, "agent_keys": 5}', 1),
  ('studio', 'Studio', '{"brands": 10, "custom_ideas_per_day": 50, "agent_keys": 20}', 2);

alter table public.profiles
  add column plan text not null default 'free' references public.plans (id);

-- Nutzer dürfen ihren Tarif nicht selbst ändern: Update nur auf erlaubte Spalten
revoke update on public.profiles from authenticated;
grant update (display_name, language, onboarding_completed_at) on public.profiles to authenticated;

-- Limit eines Nutzers; Admins (app_admins) sind unbegrenzt (null)
create or replace function public.plan_limit(uid uuid, limit_key text)
returns integer
language sql
security definer
set search_path = ''
stable
as $$
  select case
    when exists (select 1 from public.app_admins a where a.user_id = uid) then null
    else (select (p.limits ->> limit_key)::integer
          from public.profiles pr join public.plans p on p.id = pr.plan
          where pr.user_id = uid)
  end;
$$;
revoke all on function public.plan_limit(uuid, text) from public, anon;
grant execute on function public.plan_limit(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- brands
-- ---------------------------------------------------------------------------
create table public.brands (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  niche text not null check (char_length(niche) between 1 and 120),
  audience_description text not null default '' check (char_length(audience_description) <= 1000),
  audience_age_min smallint check (audience_age_min between 13 and 100),
  audience_age_max smallint check (audience_age_max between 13 and 100),
  audience_interests text[] not null default '{}',
  audience_pain_points text[] not null default '{}',
  tone text check (char_length(tone) <= 120),
  platforms text[] not null default '{}'
    check (platforms <@ array['instagram', 'tiktok', 'youtube', 'facebook', 'linkedin', 'x']::text[]),
  posting_frequency_per_week smallint not null default 3 check (posting_frequency_per_week between 1 and 21),
  language text not null default 'de' check (language in ('de', 'en')),
  -- Stil-Notizen aus der Konto-Analyse (KI liest letzte Posts)
  style_notes text check (char_length(style_notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  constraint brands_age_range check (
    audience_age_min is null or audience_age_max is null or audience_age_min <= audience_age_max
  )
);
create index brands_user_idx on public.brands (user_id, created_at);
create trigger brands_set_updated_at
  before update on public.brands
  for each row execute function public.set_updated_at();

alter table public.brands enable row level security;
grant select, insert, delete on public.brands to authenticated;
grant update (name, niche, audience_description, audience_age_min, audience_age_max, audience_interests,
  audience_pain_points, tone, platforms, posting_frequency_per_week, language) on public.brands to authenticated;
create policy "brands_select_own" on public.brands
  for select to authenticated using (user_id = (select auth.uid()));
create policy "brands_insert_own" on public.brands
  for insert to authenticated with check (user_id = (select auth.uid()) and style_notes is null);
create policy "brands_update_own" on public.brands
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "brands_delete_own" on public.brands
  for delete to authenticated using (user_id = (select auth.uid()));

-- Tarif-Limit für Marken
create or replace function public.enforce_brand_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_brands integer := public.plan_limit(new.user_id, 'brands');
begin
  if max_brands is not null
     and (select count(*) from public.brands b where b.user_id = new.user_id) >= max_brands then
    raise exception 'plan_limit_brands' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.enforce_brand_limit() from public, anon, authenticated;
create trigger brands_enforce_limit
  before insert on public.brands
  for each row execute function public.enforce_brand_limit();

-- Aktive Marke im Profil
alter table public.profiles add column active_brand_id uuid;
alter table public.profiles
  add constraint profiles_active_brand_fk foreign key (active_brand_id, user_id)
  references public.brands (id, user_id) on delete set null (active_brand_id);
grant update (active_brand_id) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- brand_id an Inhalten
-- ---------------------------------------------------------------------------
alter table public.daily_ideas add column brand_id uuid;
alter table public.projects add column brand_id uuid;
alter table public.posts add column brand_id uuid;
alter table public.social_accounts add column brand_id uuid;

alter table public.daily_ideas
  add constraint daily_ideas_brand_fk foreign key (brand_id, user_id)
  references public.brands (id, user_id) on delete cascade;
alter table public.projects
  add constraint projects_brand_fk foreign key (brand_id, user_id)
  references public.brands (id, user_id) on delete set null (brand_id);
alter table public.posts
  add constraint posts_brand_fk foreign key (brand_id, user_id)
  references public.brands (id, user_id) on delete set null (brand_id);
alter table public.social_accounts
  add constraint social_accounts_brand_fk foreign key (brand_id, user_id)
  references public.brands (id, user_id) on delete set null (brand_id);
create index daily_ideas_brand_date_idx on public.daily_ideas (brand_id, idea_date desc);
create index projects_brand_idx on public.projects (brand_id, created_at desc);
create index posts_brand_idx on public.posts (brand_id, created_at desc);

-- Bestehende Profile → erste Marke (Daten übernehmen)
insert into public.brands (user_id, name, niche, audience_description, audience_age_min, audience_age_max,
  audience_interests, audience_pain_points, tone, platforms, posting_frequency_per_week, language)
select user_id, coalesce(nullif(display_name, ''), niche), niche, coalesce(audience_description, ''),
  audience_age_min, audience_age_max, audience_interests, audience_pain_points, tone, platforms,
  greatest(1, least(21, coalesce(posting_frequency_per_week, 3))), language
from public.profiles
where niche is not null;

update public.profiles p set active_brand_id = b.id
from public.brands b where b.user_id = p.user_id;
update public.daily_ideas d set brand_id = p.active_brand_id
from public.profiles p where p.user_id = d.user_id;
update public.projects d set brand_id = p.active_brand_id
from public.profiles p where p.user_id = d.user_id;
update public.posts d set brand_id = p.active_brand_id
from public.profiles p where p.user_id = d.user_id;

-- Nischen-Felder liegen jetzt an der Marke
alter table public.profiles
  drop constraint profiles_age_range,
  drop column niche,
  drop column audience_description,
  drop column audience_age_min,
  drop column audience_age_max,
  drop column audience_interests,
  drop column audience_pain_points,
  drop column tone,
  drop column platforms,
  drop column posting_frequency_per_week;

-- ---------------------------------------------------------------------------
-- Eigene Ideen
-- ---------------------------------------------------------------------------
alter table public.daily_ideas
  add column source text not null default 'daily' check (source in ('daily', 'custom')),
  add column prompt text check (char_length(prompt) <= 500);
alter table public.daily_ideas alter column position drop not null;
alter table public.daily_ideas drop constraint daily_ideas_user_id_idea_date_position_key;
alter table public.daily_ideas add constraint daily_ideas_brand_date_position_key unique (brand_id, idea_date, position);
alter table public.daily_ideas add constraint daily_ideas_source_position check (
  (source = 'daily' and position is not null) or (source = 'custom' and position is null)
);
