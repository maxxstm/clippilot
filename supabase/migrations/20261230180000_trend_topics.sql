-- Trends nach Themen (D-107): je Nische die aktuell gebündelten Themen; geschrieben nur von research-trends.
create table public.trend_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  brand_id uuid not null,
  found_on date not null,
  rank integer not null,
  title text not null,
  summary text not null default '',
  posts integer not null default 0,
  hot boolean not null default false,
  reels jsonb not null default '[]',
  creators jsonb not null default '[]',
  created_at timestamptz not null default now(),
  foreign key (brand_id, user_id) references public.brands (id, user_id) on delete cascade
);
create index trend_topics_brand_idx on public.trend_topics (brand_id, rank);
create index trend_topics_user_id_idx on public.trend_topics (user_id);

alter table public.trend_topics enable row level security;
revoke all on public.trend_topics from anon, authenticated;
grant select on public.trend_topics to authenticated;
grant all on public.trend_topics to service_role;
create policy "trend_topics_select_own" on public.trend_topics
  for select to authenticated using (user_id = (select auth.uid()));
