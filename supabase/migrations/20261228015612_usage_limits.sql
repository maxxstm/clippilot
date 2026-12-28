-- Die übrigen Kontingente (D-087): Tagesideen, eigene Ideen, Trend-Suche und fertige Videos des Autopiloten.
-- Wirkt erst mit billing_settings.limits_enforced; bis dahin bleibt alles wie bisher.

-- Gratis: 1 Idee pro Woche und eine Trend-Suche. Mit Abo: 3 Ideen am Tag (ohne Zählen), Trends zweimal pro Woche.
update public.plans set quotas = quotas || '{"ideas": {"limit": 1, "period": "week"}, "trends": {"limit": 1, "period": "once"}}'
  where id = 'free';
update public.plans set quotas = quotas || '{"trends": {"limit": 2, "period": "week"}}' where id in ('creator', 'autopilot');

-- Gelten die Grenzen für dieses Konto?
create function public.usage_enforced(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select limits_enforced from public.billing_settings)
    and not exists (select 1 from public.app_admins a where a.user_id = uid);
$$;

-- ---------------------------------------------------------------------------
-- Ideen
-- ---------------------------------------------------------------------------

-- Wie viele Tagesideen die Nische heute bekommt: 3, bei Gratis 1 pro Woche, sonst 0. Gleicher Tag zählt nur einmal.
create function public.start_daily_ideas(uid uuid, p_brand uuid, p_date date) returns integer
language plpgsql security definer set search_path = '' as $$
begin
  if not public.usage_enforced(uid) or not exists (
    select 1 from public.profiles pr join public.plans p on p.id = pr.plan where pr.user_id = uid and p.quotas ? 'ideas'
  ) then
    return 3;
  end if;
  return case when (public.consume_usage(uid, 'ideas', 'daily:' || p_date || ':' || p_brand) ->> 'allowed')::boolean then 1 else 0 end;
end;
$$;

/*
 * Eigene Idee vor dem Erzeugen buchen. Gratis teilt sich das Kontingent mit der Wochenidee, mit Abo gilt das Tageslimit.
 * Danach geben 2 Münzen drei weitere Ideen für heute. ref gehört in refund_usage, falls es nicht klappt.
 */
create function public.start_custom_idea(uid uuid, p_coins boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/Berlin')::date;
  per_day integer := public.plan_limit(uid, 'custom_ideas_per_day');
  enforced boolean := public.usage_enforced(uid);
  -- Tarif mit gezählten Ideen (Gratis): das Kontingent ersetzt das Tageslimit
  counted boolean;
  made integer;
  covered integer;
  booking text;
  result jsonb;
begin
  counted := enforced and exists (
    select 1 from public.profiles pr join public.plans p on p.id = pr.plan where pr.user_id = uid and p.quotas ? 'ideas');
  if not counted and per_day is null then return jsonb_build_object('allowed', true); end if;

  select count(*) into made from public.daily_ideas i
    where i.user_id = uid and i.source = 'custom' and i.idea_date = today;
  -- Heute gedeckt: je Münzpaket 3 Ideen, dazu das Tageslimit bzw. die heute aus dem Kontingent gebuchten
  select 3 * count(*) filter (where e.ref like 'extra:' || today || ':%' and e.source = 'coins')
       + case when counted then count(*) filter (where e.ref like 'custom:' || today || ':%') else per_day end
    into covered from public.usage_events e
    where e.user_id = uid and e.kind = 'ideas' and e.refunded_at is null;
  if made < covered then return jsonb_build_object('allowed', true); end if;

  if counted then
    booking := 'custom:' || today || ':' || gen_random_uuid();
    result := public.consume_usage(uid, 'ideas', booking);
    if (result ->> 'allowed')::boolean or not p_coins then return result || jsonb_build_object('ref', booking); end if;
  elsif not enforced then
    return jsonb_build_object('allowed', false, 'reason', 'limit', 'limit', per_day, 'resetsAt', null, 'coinPrice', null, 'coins', 0);
  end if;
  booking := 'extra:' || today || ':' || gen_random_uuid();
  result := public.consume_usage(uid, 'ideas', booking, p_coins) || jsonb_build_object('ref', booking);
  if not counted then
    result := result || jsonb_build_object('limit', per_day, 'resetsAt', (today + 1)::timestamp at time zone 'Europe/Berlin');
  end if;
  return result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Trend-Suche: neuer Grund „limit“. Wer begrenzt ist, sucht frühestens nach drei Tagen wieder, damit sich zwei Läufe
-- über die Woche verteilen.
-- ---------------------------------------------------------------------------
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
  if spent + p_reserve > p_month_budget then return 'budget'; end if;
  if run.id is null and public.usage_enforced(p_user) and (
    exists (select 1 from public.trend_runs r where r.brand_id = p_brand and r.run_date > p_date - 3)
    -- Rund 15 Cent je Suche, bei Gratis aus dem gemeinsamen Testbudget
    or not (public.consume_usage(p_user, 'trends', p_brand || ':' || p_date, false, 15) ->> 'allowed')::boolean
  ) then
    return 'limit';
  end if;
  insert into public.trend_runs (user_id, brand_id, run_date, cost_usd)
    values (p_user, p_brand, p_date, p_reserve)
    on conflict (brand_id, run_date) do update
      set status = 'running', attempts = public.trend_runs.attempts + 1,
          cost_usd = public.trend_runs.cost_usd + excluded.cost_usd, updated_at = now();
  return 'claimed';
end;
$$;

-- Gratis zeigt 8 Beispiele zum Testen, sonst null = alle
create function public.trend_result_limit(uid uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select 8 from public.profiles p where p.user_id = uid and p.plan = 'free' and public.usage_enforced(uid);
$$;

-- ---------------------------------------------------------------------------
-- Fertige Videos: jede Fassung zählt einmal. Gescheiterte gibt es zurück, „Neu erzeugen“ bucht sie dann wieder.
-- TODO(phase-6): Münzen dafür ausgeben, sobald Vorlagen für alle offen sind; bis dahin ist nach dem Kontingent Schluss.
-- ---------------------------------------------------------------------------
create function public.charge_episode_variant() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Rund 17 Cent für Stimmen und Rendern
  if not (public.consume_usage(new.user_id, 'preset_video', new.id::text, false, 17) ->> 'allowed')::boolean then
    raise exception 'plan_limit_video' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger episode_variants_charge after insert on public.episode_variants
  for each row execute function public.charge_episode_variant();

create function public.settle_episode() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'producing' and new.status = 'failed' then
    perform public.refund_usage(v.user_id, 'preset_video', v.id::text) from public.episode_variants v where v.episode_id = new.id;
  elsif new.status = 'producing' and exists (
    select 1 from public.episode_variants v where v.episode_id = new.id
      and not (public.consume_usage(v.user_id, 'preset_video', v.id::text, false, 17) ->> 'allowed')::boolean
  ) then
    raise exception 'plan_limit_video' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger episodes_settle after update of status on public.episodes
  for each row when (old.status is distinct from new.status) execute function public.settle_episode();

-- ---------------------------------------------------------------------------
-- Übersicht für die App: jetzt auch Ideen und Trends
-- ---------------------------------------------------------------------------
create or replace function public.billing_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  s public.billing_settings;
  admin boolean;
  sub public.contracts;
  plan_row public.plans;
  k text;
  quota jsonb;
  win record;
  usage jsonb := '{}'::jsonb;
begin
  if uid is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  select * into s from public.billing_settings;
  admin := exists (select 1 from public.app_admins a where a.user_id = uid);
  sub := public.current_subscription(uid);
  select p.* into plan_row from public.profiles pr join public.plans p on p.id = pr.plan where pr.user_id = uid;
  foreach k in array array['ideas', 'trends', 'export', 'post', 'preset_video'] loop
    quota := plan_row.quotas -> k;
    continue when quota is null;
    select * into win from public.usage_window(uid, quota ->> 'period');
    usage := usage || jsonb_build_object(k, jsonb_build_object(
      'used', public.usage_count(uid, k, win.starts), 'limit', quota -> 'limit', 'period', quota ->> 'period',
      'resetsAt', win.resets));
  end loop;
  return jsonb_build_object(
    'plan', plan_row.id,
    'enforced', s.limits_enforced and not admin,
    'canBuy', exists (select 1 from public.app_secrets a where a.name = 'stripe_secret_key') and (s.sales_open or admin),
    'test', not s.live_allowed,
    'coins', public.coin_balance(uid),
    'usage', usage,
    'subscription', case when sub.id is null then null else jsonb_build_object(
      'id', sub.id, 'plan', sub.plan, 'billing', sub.billing, 'amount', sub.amount_cents,
      'periodEnd', sub.current_period_end, 'cancels', sub.cancel_at_period_end) end);
end;
$$;

revoke all on function public.usage_enforced(uuid), public.start_daily_ideas(uuid, uuid, date), public.start_custom_idea(uuid, boolean),
  public.trend_result_limit(uuid), public.charge_episode_variant(), public.settle_episode() from public, anon, authenticated;
grant execute on function public.usage_enforced(uuid), public.start_daily_ideas(uuid, uuid, date),
  public.start_custom_idea(uuid, boolean), public.trend_result_limit(uuid) to service_role;
