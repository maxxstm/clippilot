-- Sicherheits-Durchgang vor dem Store-Start (D-100)

-- ---------------------------------------------------------------------------
-- Rechte: neue Tabellen sind nicht mehr automatisch offen, bestehende nur so weit wie gedacht
-- ---------------------------------------------------------------------------
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from anon;

revoke all on all tables in schema public from anon;

-- Diese vier hatten durch Supabases Vorgaben noch alle Rechte; damit galten auch ihre Spaltenrechte nicht
revoke all on public.plans, public.brands, public.brand_accounts, public.brand_formats from authenticated;
grant select on public.plans to authenticated;
grant select, insert, delete on public.brands, public.brand_accounts, public.brand_formats to authenticated;
grant update (name, niche, audience_description, audience_age_min, audience_age_max, audience_interests,
  audience_pain_points, tone, platforms, posting_frequency_per_week, language, goal, content_pillars, camera_style,
  audience_groups, audience_region, extra_notes, trend_tags) on public.brands to authenticated;
grant update (brand_id, platform, handle) on public.brand_accounts to authenticated;
grant update (name, intro, style, parts, next_part, active) on public.brand_formats to authenticated;

-- Ideen schreibt nur der Server. Sonst ließen sie sich löschen und beliebig oft neu erzeugen.
revoke insert, update, delete on public.daily_ideas from authenticated;
grant update (status, hook, script) on public.daily_ideas to authenticated;
revoke insert, update, delete on public.idea_references from authenticated;

-- Verriet den Tarif jedes Kontos, dessen Kennung man kennt
revoke execute on function public.plan_limit(uuid, text) from authenticated;

-- ---------------------------------------------------------------------------
-- Dateien: ein Video darf nur auf den eigenen Ordner zeigen, denn der Server gibt dafür Links heraus
-- ---------------------------------------------------------------------------
create function public.is_own_file(p_path text) returns boolean
language sql stable set search_path = '' as $$
  select p_path is null or (starts_with(p_path, (select auth.uid())::text || '/') and position('..' in p_path) = 0);
$$;
revoke all on function public.is_own_file(text) from public, anon;
grant execute on function public.is_own_file(text) to authenticated, service_role;

alter policy "projects_insert_own" on public.projects
  with check (user_id = (select auth.uid()) and public.is_own_file(output_path));
alter policy "projects_update_own" on public.projects
  with check (user_id = (select auth.uid()) and public.is_own_file(output_path));
alter policy "render_jobs_update_own_browser" on public.render_jobs
  with check (user_id = (select auth.uid()) and engine = 'browser' and public.is_own_file(output_path));
alter policy "posts_insert_own_human" on public.posts
  with check (user_id = (select auth.uid()) and source = 'human' and agent_id is null and method = 'share'
    and public.is_own_file(video_path));
alter policy "posts_update_own_human" on public.posts
  with check (user_id = (select auth.uid()) and source = 'human' and agent_id is null and method = 'share'
    and public.is_own_file(video_path));

-- Speicher je Konto: 200 Videos oder 2 GB, damit niemand den gemeinsamen Speicher füllt
create function public.has_render_space() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 200 and coalesce(sum((o.metadata ->> 'size')::bigint), 0) < 2147483648
  from storage.objects o
  where o.bucket_id = 'renders' and (storage.foldername(o.name))[1] = (select auth.uid())::text;
$$;
revoke all on function public.has_render_space() from public, anon;
grant execute on function public.has_render_space() to authenticated, service_role;
alter policy "renders_insert_own" on storage.objects
  with check (bucket_id = 'renders' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.has_render_space()));

-- ---------------------------------------------------------------------------
-- Erster Admin: nur, solange es überhaupt kein anderes Konto gibt. Fehlte später einmal der Admin-Eintrag,
-- hätte sonst die nächste fremde Anmeldung die ganze App übernommen.
-- ---------------------------------------------------------------------------
create or replace function public.handle_first_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.app_admins)
     and not exists (select 1 from auth.users u where u.id <> new.id) then
    insert into public.app_admins (user_id) values (new.id);
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Trend-Suche: Mit einer Nische verschwanden auch ihre Kosten aus dem Monatsbudget. Löschen und neu anlegen
-- hätte also beliebig viele bezahlte Suchen erlaubt.
-- ---------------------------------------------------------------------------
create table public.trend_costs_deleted (
  month date primary key,
  cost_usd numeric not null default 0
);
comment on table public.trend_costs_deleted is 'Kosten der Suchläufe gelöschter Nischen; zählen weiter zum Monatsbudget';
alter table public.trend_costs_deleted enable row level security;
revoke all on public.trend_costs_deleted from anon, authenticated;
grant select, insert, update, delete on public.trend_costs_deleted to service_role;

create function public.keep_trend_cost() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.cost_usd > 0 then
    insert into public.trend_costs_deleted as t (month, cost_usd)
      values (date_trunc('month', old.run_date)::date, old.cost_usd)
      on conflict (month) do update set cost_usd = t.cost_usd + excluded.cost_usd;
  end if;
  return old;
end;
$$;
revoke execute on function public.keep_trend_cost() from public, anon, authenticated;
create trigger trend_runs_keep_cost after delete on public.trend_runs
  for each row execute function public.keep_trend_cost();

create or replace function public.claim_trend_run(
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
  spent := spent + coalesce((select sum(d.cost_usd) from public.trend_costs_deleted d
    where d.month >= date_trunc('month', p_date)::date), 0);
  if spent + p_reserve > p_month_budget then return 'budget'; end if;
  if run.id is null and public.usage_enforced(p_user) and (
    exists (select 1 from public.trend_runs r where r.brand_id = p_brand and r.run_date > p_date - 3)
    -- Rund 15 Cent je Suche, bei Gratis aus dem gemeinsamen Testbudget
    or not (public.consume_usage(p_user, 'trends', p_brand || ':' || p_date, false, 15) ->> 'allowed')::boolean
  ) then
    return 'limit';
  end if;
  -- Harte Grenze je Konto und Tag, auch wenn jemand Nischen löscht und neu anlegt
  if run.id is null and not public.consume_ai_quota(p_user, 'trends', 12) then return 'limit'; end if;
  insert into public.trend_runs (user_id, brand_id, run_date, cost_usd)
    values (p_user, p_brand, p_date, p_reserve)
    on conflict (brand_id, run_date) do update
      set status = 'running', attempts = public.trend_runs.attempts + 1,
          cost_usd = public.trend_runs.cost_usd + excluded.cost_usd, updated_at = now();
  return 'claimed';
end;
$$;
