-- Trend-Suche über Apify (D-061): täglich virale Reels pro Nische, mit fester Kostengrenze.

-- Eigene Suchbegriffe der Nische; leer = die App leitet sie aus der Nische ab
alter table public.brands
  add column trend_tags text[] not null default '{}' check (cardinality(trend_tags) <= 3);
grant update (trend_tags) on public.brands to authenticated;

-- Ein Lauf pro Nische und Tag. Zugleich das Kostenbuch: cost_usd ist reserviert, bis das Ergebnis da ist.
-- Beim Löschen einer Nische bleiben die Kosten stehen, sonst ließe sich die Grenze umgehen.
create table public.trend_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  brand_id uuid,
  run_date date not null,
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  attempts integer not null default 1,
  tags text[] not null default '{}',
  items integer not null default 0,
  cost_usd numeric(8, 4) not null default 0 check (cost_usd >= 0),
  updated_at timestamptz not null default now(),
  unique (brand_id, run_date),
  foreign key (brand_id, user_id) references public.brands (id, user_id) on delete set null (brand_id)
);
create index trend_runs_run_date_idx on public.trend_runs (run_date);
create index trend_runs_user_id_idx on public.trend_runs (user_id);

create table public.trend_reels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  brand_id uuid not null,
  found_on date not null,
  rank integer not null,
  url text not null check (url ~ '^https://'),
  platform text not null default 'instagram' check (platform in ('instagram', 'tiktok', 'youtube', 'snapchat')),
  creator_handle text,
  title text,
  hashtags text[] not null default '{}',
  sound text,
  view_count bigint,
  like_count bigint,
  comment_count bigint,
  duration_seconds integer,
  posted_at timestamptz,
  transcript text,
  video_url text check (video_url is null or video_url ~ '^https://'),
  thumbnail_url text check (thumbnail_url is null or thumbnail_url ~ '^https://'),
  created_at timestamptz not null default now(),
  unique (brand_id, url),
  foreign key (brand_id, user_id) references public.brands (id, user_id) on delete cascade
);
create index trend_reels_brand_day_idx on public.trend_reels (brand_id, found_on desc, rank);
create index trend_reels_user_id_idx on public.trend_reels (user_id);

-- Nutzer lesen nur Eigenes, geschrieben wird ausschließlich in der Edge Function
alter table public.trend_runs enable row level security;
alter table public.trend_reels enable row level security;
revoke all on public.trend_runs, public.trend_reels from anon, authenticated;
grant select on public.trend_runs, public.trend_reels to authenticated;
grant all on public.trend_runs, public.trend_reels to service_role;
create policy "trend_runs_select_own" on public.trend_runs
  for select to authenticated using (user_id = (select auth.uid()));
create policy "trend_reels_select_own" on public.trend_reels
  for select to authenticated using (user_id = (select auth.uid()));

/**
 * Reserviert den heutigen Lauf einer Nische samt Höchstkosten. Alles in einer Sperre, damit gleichzeitige
 * Aufrufe weder doppelt suchen noch die Monatsgrenze überschreiten.
 */
create function public.claim_trend_run(
  p_brand uuid, p_user uuid, p_date date, p_reserve numeric, p_month_budget numeric
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  run public.trend_runs;
  spent numeric;
begin
  perform pg_advisory_xact_lock(hashtext('clippilot_trend_runs'));
  select * into run from public.trend_runs where brand_id = p_brand and run_date = p_date;
  if run.status = 'done' then return 'done'; end if;
  if run.status = 'running' and run.updated_at > now() - interval '5 minutes' then return 'running'; end if;
  if run.attempts >= 2 then return 'exhausted'; end if;
  select coalesce(sum(cost_usd), 0) into spent from public.trend_runs
    where run_date >= date_trunc('month', p_date)::date;
  if spent + p_reserve > p_month_budget then return 'budget'; end if;
  insert into public.trend_runs (user_id, brand_id, run_date, cost_usd)
    values (p_user, p_brand, p_date, p_reserve)
    on conflict (brand_id, run_date) do update
      set status = 'running', attempts = public.trend_runs.attempts + 1,
          cost_usd = public.trend_runs.cost_usd + excluded.cost_usd, updated_at = now();
  return 'claimed';
end;
$$;
revoke all on function public.claim_trend_run(uuid, uuid, date, numeric, numeric) from public, anon, authenticated;
grant execute on function public.claim_trend_run(uuid, uuid, date, numeric, numeric) to service_role;

-- Cron: eine Anfrage pro aktiver Nische, damit jede ihr eigenes Zeitfenster hat
create function public.invoke_trend_research()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_url text;
  secret text;
  brand uuid;
  sent integer := 0;
begin
  select decrypted_secret into base_url from vault.decrypted_secrets where name = 'clippilot_functions_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'clippilot_cron_secret';
  if base_url is null or secret is null then
    raise notice 'clippilot_functions_url oder clippilot_cron_secret fehlt im Vault – übersprungen';
    return 0;
  end if;
  for brand in
    select b.id from public.profiles p
    join public.brands b on b.id = p.active_brand_id
    where p.onboarding_completed_at is not null and not b.is_demo
  loop
    perform net.http_post(
      url := rtrim(base_url, '/') || '/research-trends',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
      body := jsonb_build_object('brandId', brand),
      timeout_milliseconds := 150000
    );
    sent := sent + 1;
  end loop;
  return sent;
end;
$$;
revoke all on function public.invoke_trend_research() from public, anon, authenticated;

-- 03:30 UTC, eine halbe Stunde vor den Tagesideen: so bauen die Ideen schon auf den neuen Trends auf
select cron.schedule('clippilot-trend-research', '30 3 * * *', 'select public.invoke_trend_research()');
