-- Insights (D-078): Zahlen aller Videos auf den verbundenen Konten, auch wenn sie nicht über ClipPilot liefen.
-- Geschrieben wird nur vom Server (sync-insights); Nutzer lesen ihre eigenen Zeilen.

alter table public.posts add constraint posts_id_user_key unique (id, user_id);

alter table public.social_accounts
  add column insights_synced_at timestamptz,
  -- Warum zuletzt keine oder nicht alle Zahlen kamen; null = alles gut
  add column insights_error text check (insights_error in ('missing_permission', 'expired', 'failed'));

create table public.social_videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  social_account_id uuid not null,
  -- Beitrag, den ClipPilot dazu kennt
  post_id uuid,
  -- Dasselbe Video auf mehreren Plattformen teilt sich eine Gruppe (bei ClipPilot-Videos die Projekt-ID)
  group_id uuid not null,
  platform text not null check (platform in ('instagram', 'tiktok', 'youtube')),
  external_id text not null check (char_length(external_id) between 1 and 100),
  title text not null default '' check (char_length(title) <= 300),
  caption text not null default '' check (char_length(caption) <= 5000),
  permalink text check (permalink ~* '^https://'),
  cover_url text check (cover_url ~* '^https?://'),
  published_at timestamptz not null,
  -- null = die Plattform nennt diese Zahl nicht
  views bigint,
  likes bigint,
  comments bigint,
  shares bigint,
  saves bigint,
  reach bigint,
  avg_watch_ms integer,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (social_account_id, external_id),
  unique (id, user_id),
  -- Konto getrennt: die von der Plattform geladenen Daten verschwinden mit
  foreign key (social_account_id, user_id) references public.social_accounts (id, user_id) on delete cascade,
  foreign key (post_id, user_id) references public.posts (id, user_id) on delete set null (post_id)
);
create index social_videos_user_idx on public.social_videos (user_id, published_at desc);
create index social_videos_post_idx on public.social_videos (post_id) where post_id is not null;

-- Stand der Aufrufe pro Tag, daraus entsteht der Verlauf
create table public.social_video_days (
  video_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  views bigint not null,
  primary key (video_id, day),
  foreign key (video_id, user_id) references public.social_videos (id, user_id) on delete cascade
);
create index social_video_days_user_idx on public.social_video_days (user_id, day desc);

alter table public.social_videos enable row level security;
alter table public.social_video_days enable row level security;
revoke all on public.social_videos, public.social_video_days from anon, authenticated;
grant select on public.social_videos, public.social_video_days to authenticated;
grant all on public.social_videos, public.social_video_days to service_role;
create policy "social_videos_select_own" on public.social_videos
  for select to authenticated using (user_id = (select auth.uid()));
create policy "social_video_days_select_own" on public.social_video_days
  for select to authenticated using (user_id = (select auth.uid()));

-- Konten zum Abgleich übernehmen, jedes höchstens einmal pro Zeitspanne (p_user = null: alle Nutzer, für den Cron)
create function public.claim_insight_accounts(p_user uuid, p_min_age_minutes integer, p_limit integer)
returns setof public.social_accounts
language sql
security definer
set search_path = ''
as $$
  update public.social_accounts a set insights_synced_at = now()
  where a.id in (
    select s.id from public.social_accounts s
    where s.status = 'connected' and s.platform in ('instagram', 'tiktok', 'youtube')
      and (p_user is null or s.user_id = p_user)
      and (s.insights_synced_at is null or s.insights_synced_at < now() - make_interval(mins => p_min_age_minutes))
    order by s.insights_synced_at nulls first limit p_limit for update skip locked
  )
  returning a.*;
$$;
revoke all on function public.claim_insight_accounts(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.claim_insight_accounts(uuid, integer, integer) to service_role;

-- Stündlich nachsehen; jedes Konto wird etwa alle sechs Stunden abgeglichen
create function public.invoke_sync_insights()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_url text;
  secret text;
begin
  if not exists (
    select 1 from public.social_accounts
    where status = 'connected' and platform in ('instagram', 'tiktok', 'youtube')
      and (insights_synced_at is null or insights_synced_at < now() - interval '350 minutes')
  ) then
    return false;
  end if;
  select decrypted_secret into base_url from vault.decrypted_secrets where name = 'clippilot_functions_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'clippilot_cron_secret';
  if base_url is null or secret is null then
    raise notice 'clippilot_functions_url oder clippilot_cron_secret fehlt im Vault – übersprungen';
    return false;
  end if;
  perform net.http_post(
    url := rtrim(base_url, '/') || '/sync-insights',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  );
  return true;
end;
$$;
revoke all on function public.invoke_sync_insights() from public, anon, authenticated;
select cron.schedule('clippilot-insights', '23 * * * *', 'select public.invoke_sync_insights()');
