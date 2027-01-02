-- Geld verdienen (D-150): übernommene Kampagnen fremder Anbieter, ihre Videos und was sie bringen.
-- Die Liste der Programme selbst steht in der App, Geld fließt nur beim Anbieter.
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  brand_id uuid not null,
  -- Kennung aus apps/mobile/src/features/earn/programs.ts oder 'other'
  program text not null check (program ~ '^[a-z-]{2,40}$'),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  url text check (url ~ '^https://' and char_length(url) <= 500),
  -- Vorgaben der Marke, daraus entsteht das Skript
  brief text not null default '' check (char_length(brief) <= 3000),
  -- Pflicht-Hashtags und Erwähnungen
  tags text not null default '' check (char_length(tags) <= 300),
  currency text not null default 'EUR' check (currency in ('EUR', 'USD')),
  per_thousand numeric(8, 2) check (per_thousand > 0),
  per_video numeric(8, 2) check (per_video > 0),
  max_per_video numeric(10, 2) check (max_per_video > 0),
  ends_on date,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (brand_id, user_id) references public.brands (id, user_id) on delete cascade
);
create index campaigns_brand_idx on public.campaigns (brand_id, created_at desc);
create trigger set_updated_at before update on public.campaigns
  for each row execute function public.set_updated_at();

alter table public.daily_ideas
  add column campaign_id uuid,
  add constraint daily_ideas_campaign_fk foreign key (campaign_id, user_id)
    references public.campaigns (id, user_id) on delete set null (campaign_id);
create index daily_ideas_campaign_idx on public.daily_ideas (campaign_id) where campaign_id is not null;

alter table public.projects
  add column campaign_id uuid,
  add constraint projects_campaign_fk foreign key (campaign_id, user_id)
    references public.campaigns (id, user_id) on delete set null (campaign_id);
create index projects_campaign_idx on public.projects (campaign_id) where campaign_id is not null;

-- Beim Anbieter eingereicht und was wirklich ausgezahlt wurde; eigene Tabelle, weil nur der Server Beiträge ändert
create table public.campaign_entries (
  post_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  submitted_at timestamptz,
  paid numeric(10, 2) check (paid >= 0),
  updated_at timestamptz not null default now(),
  foreign key (post_id, user_id) references public.posts (id, user_id) on delete cascade
);
create trigger set_updated_at before update on public.campaign_entries
  for each row execute function public.set_updated_at();

alter table public.campaigns enable row level security;
alter table public.campaign_entries enable row level security;
revoke all on public.campaigns, public.campaign_entries from anon, authenticated;
grant select, insert, update, delete on public.campaigns, public.campaign_entries to authenticated;
grant all on public.campaigns, public.campaign_entries to service_role;
create policy "campaigns_own" on public.campaigns
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "campaign_entries_own" on public.campaign_entries
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
