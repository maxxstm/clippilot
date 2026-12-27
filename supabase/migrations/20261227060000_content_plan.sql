-- Ideen merken und im Kalender einplanen, Beiträge zur gewünschten Zeit posten (D-064, D-065)

-- ---------------------------------------------------------------------------
-- content_plan: gemerkte Ideen und Reels (planned_on = null) und Einträge an einem Tag
-- ---------------------------------------------------------------------------
create table public.content_plan (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  brand_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  note text not null default '' check (char_length(note) <= 2000),
  idea_id uuid,
  reel_url text check (reel_url ~ '^https://' and char_length(reel_url) <= 500),
  reel_creator text check (char_length(reel_creator) <= 100),
  planned_on date,
  planned_time time,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, idea_id),
  unique (brand_id, reel_url),
  foreign key (brand_id, user_id) references public.brands (id, user_id) on delete cascade,
  -- Der Eintrag bleibt mit seinem Titel stehen, auch wenn die Idee gelöscht wird
  foreign key (idea_id, user_id) references public.daily_ideas (id, user_id) on delete set null (idea_id),
  constraint content_plan_time_needs_day check (planned_time is null or planned_on is not null)
);
create index content_plan_brand_day_idx on public.content_plan (brand_id, planned_on);
create trigger set_updated_at before update on public.content_plan
  for each row execute function public.set_updated_at();

alter table public.content_plan enable row level security;
revoke all on public.content_plan from anon, authenticated;
grant select, insert, update, delete on public.content_plan to authenticated;
grant all on public.content_plan to service_role;
create policy "content_plan_own" on public.content_plan
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- posts: geplant = der Server postet zur Zeit in scheduled_at
-- ---------------------------------------------------------------------------
alter table public.posts drop constraint posts_status_check;
alter table public.posts add constraint posts_status_check
  check (status in ('draft', 'planned', 'scheduled', 'published', 'failed'));
alter table public.posts add constraint posts_planned_needs_time
  check (status <> 'planned' or (scheduled_at is not null and method = 'api'));
create unique index posts_one_planned on public.posts (project_id, platform) where status = 'planned';
create index posts_open_idx on public.posts (scheduled_at) where status in ('planned', 'scheduled');

-- Fällige Beiträge genau einmal zum Hochladen übernehmen. Was über sechs Stunden zu spät wäre, wird nicht mehr gepostet.
create function public.claim_due_posts(p_limit integer)
returns setof public.posts
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.posts set status = 'failed', error = 'Zeitpunkt verpasst, bitte neu planen'
    where status = 'planned' and scheduled_at < now() - interval '6 hours';
  return query
    update public.posts p set status = 'scheduled'
    where p.id in (
      select d.id from public.posts d
      where d.status = 'planned' and d.scheduled_at <= now()
      order by d.scheduled_at limit p_limit for update skip locked
    )
    returning p.*;
end;
$$;
revoke all on function public.claim_due_posts(integer) from public, anon, authenticated;
grant execute on function public.claim_due_posts(integer) to service_role;

-- Jede Minute nachsehen; die Function wird nur gerufen, wenn wirklich etwas ansteht
create function public.invoke_due_posts()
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
    select 1 from public.posts
    where (status = 'planned' and scheduled_at <= now())
       or (status = 'scheduled' and method = 'api' and scheduled_at is not null
           and updated_at > now() - interval '1 day'
           and (container_id is not null or updated_at < now() - interval '15 minutes'))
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
    url := rtrim(base_url, '/') || '/publish-post',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    body := jsonb_build_object('action', 'due'),
    timeout_milliseconds := 150000
  );
  return true;
end;
$$;
revoke all on function public.invoke_due_posts() from public, anon, authenticated;
select cron.schedule('clippilot-due-posts', '* * * * *', 'select public.invoke_due_posts()');

-- ---------------------------------------------------------------------------
-- Shares der Trend-Reels (Apify liefert sie nur im Bezahltarif)
-- ---------------------------------------------------------------------------
alter table public.trend_reels add column share_count bigint;

-- ---------------------------------------------------------------------------
-- Demo-Modus entfernt (Max, 2026-12-27): wer noch darin steckt, landet in seiner eigenen Nische.
-- `brands.is_demo` bleibt vorerst (immer false), weil Policy, Tarif-Limit und Cron die Spalte noch prüfen (D-066).
-- ---------------------------------------------------------------------------
update public.profiles p set active_brand_id = coalesce(
    (select b.id from public.brands b where b.id = p.demo_return_brand_id and not b.is_demo),
    (select b.id from public.brands b where b.user_id = p.user_id and not b.is_demo order by b.created_at limit 1))
  where p.active_brand_id in (select id from public.brands where is_demo);
delete from public.posts where brand_id in (select id from public.brands where is_demo);
delete from public.projects where brand_id in (select id from public.brands where is_demo);
delete from public.viral_references where brand_id in (select id from public.brands where is_demo);
delete from public.brands where is_demo;
drop function public.enable_demo();
drop function public.disable_demo();
alter table public.profiles drop column demo_return_brand_id;
