-- Nischen-Ausbau (Max, 2026-12-16): Snapchat als Plattform, Konten pro Nische,
-- wiederkehrende Formate und eigene Vorbild-Reels pro Nische. Nische = Tabelle brands (D-039, D-043).

-- ---------------------------------------------------------------------------
-- Snapchat überall dort erlauben, wo Ziel-Plattformen stehen
-- ---------------------------------------------------------------------------
alter table public.brands drop constraint brands_platforms_check;
alter table public.brands add constraint brands_platforms_check
  check (platforms <@ array['instagram', 'tiktok', 'youtube', 'snapchat', 'facebook', 'linkedin', 'x']::text[]);
alter table public.daily_ideas drop constraint daily_ideas_platforms_check;
alter table public.daily_ideas add constraint daily_ideas_platforms_check
  check (platforms <@ array['instagram', 'tiktok', 'youtube', 'snapchat', 'facebook', 'linkedin', 'x']::text[]);
alter table public.social_accounts drop constraint social_accounts_platform_check;
alter table public.social_accounts add constraint social_accounts_platform_check
  check (platform in ('instagram', 'tiktok', 'youtube', 'snapchat', 'facebook', 'linkedin', 'x'));
alter table public.posts drop constraint posts_platform_check;
alter table public.posts add constraint posts_platform_check
  check (platform in ('instagram', 'tiktok', 'youtube', 'snapchat', 'facebook', 'linkedin', 'x'));

-- ---------------------------------------------------------------------------
-- brand_accounts: welches Konto pro Plattform zu einer Nische gehört (Handle, kein Token)
-- Tokens für API-Posting bleiben in social_accounts / Vault.
-- ---------------------------------------------------------------------------
create table public.brand_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  brand_id uuid not null,
  platform text not null check (platform in ('instagram', 'tiktok', 'youtube', 'snapchat')),
  handle text not null check (char_length(handle) between 1 and 60 and handle !~ '\s'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, platform),
  foreign key (brand_id, user_id) references public.brands (id, user_id) on delete cascade
);
create index brand_accounts_user_idx on public.brand_accounts (user_id);
create trigger brand_accounts_set_updated_at
  before update on public.brand_accounts
  for each row execute function public.set_updated_at();
alter table public.brand_accounts enable row level security;
grant select, insert, delete on public.brand_accounts to authenticated;
grant update (handle) on public.brand_accounts to authenticated;
create policy "brand_accounts_select_own" on public.brand_accounts
  for select to authenticated using (user_id = (select auth.uid()));
create policy "brand_accounts_insert_own" on public.brand_accounts
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "brand_accounts_update_own" on public.brand_accounts
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "brand_accounts_delete_own" on public.brand_accounts
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- brand_formats: wiederkehrende Serien (gleicher Einstieg, Stil, mehrere Parts)
-- ---------------------------------------------------------------------------
create table public.brand_formats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  brand_id uuid not null,
  name text not null check (char_length(name) between 1 and 80),
  intro text not null default '' check (char_length(intro) <= 500),
  style text not null default '' check (char_length(style) <= 1000),
  parts smallint not null default 3 check (parts between 1 and 50),
  next_part smallint not null default 1 check (next_part between 1 and 50),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (brand_id, user_id) references public.brands (id, user_id) on delete cascade
);
create index brand_formats_brand_idx on public.brand_formats (brand_id, created_at);
create index brand_formats_user_idx on public.brand_formats (user_id);
create trigger brand_formats_set_updated_at
  before update on public.brand_formats
  for each row execute function public.set_updated_at();
alter table public.brand_formats enable row level security;
grant select, insert, delete on public.brand_formats to authenticated;
grant update (name, intro, style, parts, next_part, active) on public.brand_formats to authenticated;
create policy "brand_formats_select_own" on public.brand_formats
  for select to authenticated using (user_id = (select auth.uid()));
create policy "brand_formats_insert_own" on public.brand_formats
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "brand_formats_update_own" on public.brand_formats
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "brand_formats_delete_own" on public.brand_formats
  for delete to authenticated using (user_id = (select auth.uid()));

-- Ideen können zu einem Format-Part gehören
alter table public.daily_ideas
  add column format_id uuid references public.brand_formats (id) on delete set null,
  add column format_part smallint check (format_part between 1 and 50);

-- ---------------------------------------------------------------------------
-- Eigene Vorbild-Reels pro Nische: viral_references bekommt brand_id
-- ---------------------------------------------------------------------------
alter table public.viral_references
  add column brand_id uuid,
  add constraint viral_references_brand_fk foreign key (brand_id, user_id)
    references public.brands (id, user_id) on delete cascade;
alter table public.viral_references drop constraint viral_references_platform_check;
alter table public.viral_references add constraint viral_references_platform_check
  check (platform in ('instagram', 'tiktok', 'youtube', 'snapchat'));
alter table public.idea_references drop constraint idea_references_platform_check;
alter table public.idea_references add constraint idea_references_platform_check
  check (platform in ('instagram', 'tiktok', 'youtube', 'snapchat'));
create index viral_references_brand_idx on public.viral_references (brand_id);
