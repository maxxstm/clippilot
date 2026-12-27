-- Abos, Verbrauch und Münzen (D-081). Gezählt wird ab sofort, gesperrt erst mit billing_settings.limits_enforced.

-- ---------------------------------------------------------------------------
-- Schalter und Preise in Münzen (eine Zeile, nur service_role)
-- ---------------------------------------------------------------------------
create table public.billing_settings (
  id boolean primary key default true check (id),
  -- Grenzen aus dem Abo-Vergleich durchsetzen
  limits_enforced boolean not null default false,
  -- Alle dürfen kaufen; vorher nur Admins im Testmodus
  sales_open boolean not null default false,
  -- Echte Stripe-Schlüssel und damit echtes Geld zulassen
  live_allowed boolean not null default false,
  -- Stripe verkauft im eigenen Namen und führt die Mehrwertsteuer ab (3,5 % extra)
  managed_payments boolean not null default true,
  -- Obergrenze für die Kosten aller Gratis-Tests zusammen, pro Kalendermonat
  trial_budget_cents integer not null default 2000 check (trial_budget_cents >= 0),
  coin_prices jsonb not null default '{"export": 1, "ideas": 2, "trends": 3, "preset_video": 20}'::jsonb,
  updated_at timestamptz not null default now()
);
create trigger set_updated_at before update on public.billing_settings
  for each row execute function public.set_updated_at();
insert into public.billing_settings default values;
alter table public.billing_settings enable row level security;
revoke all on public.billing_settings from anon, authenticated;
grant all on public.billing_settings to service_role;

-- ---------------------------------------------------------------------------
-- Tarife: Kontingente je Art. limit null = unbegrenzt, fehlt die Art = nur mit Münzen.
-- period: week (Mo–So, Berlin), month (ab Abschluss des Abos gerechnet), once (insgesamt)
-- ---------------------------------------------------------------------------
alter table public.plans add column quotas jsonb not null default '{}'::jsonb check (jsonb_typeof(quotas) = 'object');
update public.plans set quotas = '{
  "export": {"limit": 1, "period": "week"},
  "post": {"limit": 3, "period": "once"},
  "preset_video": {"limit": 3, "period": "once"}
}'::jsonb where id = 'free';
insert into public.plans (id, name, limits, quotas, sort) values
  ('creator', 'Creator', '{"brands": 1, "custom_ideas_per_day": 3, "agent_keys": 1}', '{
    "export": {"limit": 30, "period": "month"},
    "post": {"limit": null}
  }', 3),
  ('autopilot', 'Autopilot', '{"brands": 2, "custom_ideas_per_day": 3, "agent_keys": 1}', '{
    "export": {"limit": 60, "period": "month"},
    "post": {"limit": null},
    "preset_video": {"limit": 30, "period": "month"}
  }', 4);

-- ---------------------------------------------------------------------------
-- Verträge: jeder Kauf eine Zeile, die id ist die Vertragsnummer
-- ---------------------------------------------------------------------------
create table public.contracts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('subscription', 'coins')),
  plan text check (plan in ('creator', 'autopilot')),
  billing text check (billing in ('monthly', 'yearly')),
  coins integer check (coins > 0),
  amount_cents integer not null check (amount_cents > 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'ended', 'withdrawn', 'refunded')),
  paid_at timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  stripe_session_id text unique,
  stripe_customer_id text,
  stripe_subscription_id text unique,
  stripe_payment_intent_id text unique,
  livemode boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'subscription' and plan is not null and billing is not null and coins is null)
      or (kind = 'coins' and coins is not null and plan is null and billing is null))
);
create index contracts_user_idx on public.contracts (user_id, created_at desc);
create trigger set_updated_at before update on public.contracts
  for each row execute function public.set_updated_at();
alter table public.contracts enable row level security;
revoke all on public.contracts from anon, authenticated;
grant select (id, user_id, kind, plan, billing, coins, amount_cents, status, paid_at, current_period_end,
  cancel_at_period_end, livemode, created_at) on public.contracts to authenticated;
grant all on public.contracts to service_role;
create policy "contracts_select_own" on public.contracts
  for select to authenticated using (user_id = (select auth.uid()));

-- Eingegangene Kündigungen und Widerrufe, auch ohne Anmeldung. Bleiben als Nachweis nach dem Löschen des Kontos.
create table public.contract_notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  contract_id uuid references public.contracts (id) on delete set null,
  kind text not null check (kind in ('cancel', 'withdraw')),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 254),
  contract_ref text not null check (char_length(contract_ref) between 1 and 120),
  -- Grund einer außerordentlichen Kündigung
  reason text check (char_length(reason) <= 1000),
  -- Leer = von Hand zu prüfen (ohne Anmeldung oder mit Grund)
  handled_at timestamptz,
  -- Empfangsbestätigung per E-Mail; TODO(phase-6): Versand
  emailed_at timestamptz,
  created_at timestamptz not null default now()
);
create index contract_notices_user_idx on public.contract_notices (user_id);
create index contract_notices_contract_idx on public.contract_notices (contract_id);
create index contract_notices_created_idx on public.contract_notices (created_at);
alter table public.contract_notices enable row level security;
revoke all on public.contract_notices from anon, authenticated;
grant select on public.contract_notices to authenticated;
grant all on public.contract_notices to service_role;
create policy "contract_notices_select_own" on public.contract_notices
  for select to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Münzen und Verbrauch
-- ---------------------------------------------------------------------------
create table public.coin_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  delta integer not null check (delta <> 0),
  reason text not null check (reason in ('purchase', 'spend', 'return', 'revoke')),
  -- Vertrag bzw. Verbrauch, auf den sich die Buchung bezieht
  ref uuid not null,
  created_at timestamptz not null default now(),
  unique (reason, ref)
);
create index coin_ledger_user_idx on public.coin_ledger (user_id);
alter table public.coin_ledger enable row level security;
revoke all on public.coin_ledger from anon, authenticated;
grant select on public.coin_ledger to authenticated;
grant all on public.coin_ledger to service_role;
create policy "coin_ledger_select_own" on public.coin_ledger
  for select to authenticated using (user_id = (select auth.uid()));

create table public.usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('export', 'post', 'preset_video', 'ideas', 'trends')),
  -- Wofür: z. B. die ID des Projekts
  ref text not null check (char_length(ref) between 1 and 100),
  -- plan = zählt aufs Kontingent, coins = mit Münzen bezahlt, open = Grenzen aus oder Admin
  source text not null check (source in ('plan', 'coins', 'open')),
  -- Gratis-Test: zählt zum gemeinsamen Testbudget
  trial boolean not null default false,
  cost_cents numeric(8, 2) not null default 0 check (cost_cents >= 0),
  refunded_at timestamptz,
  created_at timestamptz not null default now()
);
create index usage_events_user_idx on public.usage_events (user_id, kind, created_at desc);
create index usage_events_trial_idx on public.usage_events (created_at) where trial;
alter table public.usage_events enable row level security;
revoke all on public.usage_events from anon, authenticated;
grant all on public.usage_events to service_role;

-- ---------------------------------------------------------------------------
-- Rechnen
-- ---------------------------------------------------------------------------
create function public.coin_balance(uid uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(delta), 0)::integer from public.coin_ledger where user_id = uid;
$$;

-- Laufendes Abo; ein zweites gleichzeitiges gewinnt nur, wenn es das größere ist
create function public.current_subscription(uid uuid) returns public.contracts
language sql stable security definer set search_path = '' as $$
  select c from public.contracts c
  where c.user_id = uid and c.kind = 'subscription' and c.status = 'paid'
  order by c.plan = 'autopilot' desc, c.paid_at desc limit 1;
$$;

-- Beginn und Ende des Zeitraums, in dem gezählt wird
create function public.usage_window(uid uuid, period text, out starts timestamptz, out resets timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  anchor timestamptz;
  n integer;
begin
  if period = 'week' then
    starts := date_trunc('week', now(), 'Europe/Berlin');
    resets := ((starts at time zone 'Europe/Berlin') + interval '7 days') at time zone 'Europe/Berlin';
  elsif period = 'month' then
    anchor := coalesce((public.current_subscription(uid)).paid_at, date_trunc('month', now(), 'Europe/Berlin'));
    n := (extract(year from age(now(), anchor)) * 12 + extract(month from age(now(), anchor)))::integer;
    -- age() und Addition runden am Monatsende verschieden
    if anchor + make_interval(months => n + 1) <= now() then n := n + 1; end if;
    if anchor + make_interval(months => n) > now() then n := n - 1; end if;
    starts := anchor + make_interval(months => n);
    resets := anchor + make_interval(months => n + 1);
  else
    starts := '-infinity';
    resets := null;
  end if;
end;
$$;

create function public.usage_count(uid uuid, p_kind text, since timestamptz) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.usage_events
  where user_id = uid and kind = p_kind and source = 'plan' and refunded_at is null and created_at >= since;
$$;

/*
 * Verbrauch prüfen und buchen, in einem Schritt.
 * p_coins: Die Person hat zugestimmt, mit Münzen zu bezahlen.
 * p_free_again: Für dieselbe Sache in dieser Zeit nicht noch einmal zählen (null = nie wieder).
 */
create function public.consume_usage(
  uid uuid, p_kind text, p_ref text,
  p_coins boolean default false, p_cost_cents numeric default 0, p_free_again interval default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  settings public.billing_settings;
  plan_id text;
  quota jsonb;
  max_count integer;
  used integer;
  win record;
  price integer;
  balance integer;
  is_trial boolean;
  denied text;
  event uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('clippilot_usage:' || uid::text, 0));
  if exists (
    select 1 from public.usage_events e
    where e.user_id = uid and e.kind = p_kind and e.ref = p_ref and e.refunded_at is null
      and (p_free_again is null or e.created_at > now() - p_free_again)
  ) then
    return jsonb_build_object('allowed', true, 'source', 'repeat');
  end if;

  select * into settings from public.billing_settings;
  if not settings.limits_enforced or exists (select 1 from public.app_admins a where a.user_id = uid) then
    insert into public.usage_events (user_id, kind, ref, source, cost_cents)
      values (uid, p_kind, p_ref, 'open', p_cost_cents);
    return jsonb_build_object('allowed', true, 'source', 'open');
  end if;

  select p.id, p.quotas -> p_kind into plan_id, quota
    from public.profiles pr join public.plans p on p.id = pr.plan where pr.user_id = uid;
  if plan_id is null then raise exception 'no_profile' using errcode = 'P0002'; end if;
  is_trial := plan_id = 'free';
  max_count := (quota ->> 'limit')::integer;
  select * into win from public.usage_window(uid, quota ->> 'period');
  used := public.usage_count(uid, p_kind, win.starts);

  if quota is not null and (max_count is null or used < max_count) then
    if is_trial and p_cost_cents > 0 then
      perform pg_advisory_xact_lock(hashtextextended('clippilot_trial_budget', 0));
      if (select coalesce(sum(e.cost_cents), 0) from public.usage_events e
          where e.trial and e.refunded_at is null
            and e.created_at >= date_trunc('month', now(), 'Europe/Berlin')) + p_cost_cents
         > settings.trial_budget_cents then
        denied := 'budget';
      end if;
    end if;
    if denied is null then
      insert into public.usage_events (user_id, kind, ref, source, trial, cost_cents)
        values (uid, p_kind, p_ref, 'plan', is_trial, p_cost_cents);
      return jsonb_build_object('allowed', true, 'source', 'plan', 'used', used + 1, 'limit', max_count);
    end if;
  end if;

  price := (settings.coin_prices ->> p_kind)::integer;
  balance := public.coin_balance(uid);
  if p_coins and price is not null and balance >= price then
    insert into public.usage_events (user_id, kind, ref, source, cost_cents)
      values (uid, p_kind, p_ref, 'coins', p_cost_cents) returning id into event;
    insert into public.coin_ledger (user_id, delta, reason, ref) values (uid, -price, 'spend', event);
    return jsonb_build_object('allowed', true, 'source', 'coins', 'coins', balance - price);
  end if;
  return jsonb_build_object('allowed', false, 'reason', coalesce(denied, 'limit'), 'used', used, 'limit', max_count,
    'resetsAt', win.resets, 'coinPrice', price, 'coins', balance);
end;
$$;

-- Hat nicht geklappt: Kontingent bzw. Münzen zurückgeben
create function public.refund_usage(uid uuid, p_kind text, p_ref text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  event public.usage_events;
begin
  perform pg_advisory_xact_lock(hashtextextended('clippilot_usage:' || uid::text, 0));
  select * into event from public.usage_events e
    where e.user_id = uid and e.kind = p_kind and e.ref = p_ref and e.refunded_at is null
    order by e.created_at desc limit 1;
  if event.id is null then return false; end if;
  update public.usage_events set refunded_at = now() where id = event.id;
  insert into public.coin_ledger (user_id, delta, reason, ref)
    select uid, -l.delta, 'return', event.id from public.coin_ledger l where l.reason = 'spend' and l.ref = event.id;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Export: vor dem Rendern buchen. Dasselbe Projekt darf man einen Tag lang nachbessern.
-- ---------------------------------------------------------------------------
create function public.start_export(p_project uuid, p_coins boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.projects p where p.id = p_project and p.user_id = auth.uid()) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return public.consume_usage(auth.uid(), 'export', p_project::text, p_coins, 0, interval '24 hours');
end;
$$;

create function public.enforce_export() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Server (service_role) rendert auf eigene Rechnung und bucht selbst
  if auth.uid() is null or new.output_path is null then return new; end if;
  if tg_op = 'UPDATE' and new.output_path is not distinct from old.output_path then return new; end if;
  if (select limits_enforced from public.billing_settings)
     and not exists (select 1 from public.app_admins a where a.user_id = new.user_id)
     and not exists (
       select 1 from public.usage_events e
       where e.user_id = new.user_id and e.kind = 'export' and e.ref = new.id::text
         and e.refunded_at is null and e.created_at > now() - interval '24 hours') then
    raise exception 'plan_limit_export' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger projects_enforce_export before insert or update of output_path on public.projects
  for each row execute function public.enforce_export();

-- ---------------------------------------------------------------------------
-- Stand aus Stripe übernehmen (nur die Function „billing“)
-- ---------------------------------------------------------------------------
create function public.sync_plan(uid uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  next_plan text := coalesce((public.current_subscription(uid)).plan, 'free');
begin
  update public.profiles set plan = next_plan where user_id = uid and plan is distinct from next_plan;
  return next_plan;
end;
$$;

-- Mehrfach aufrufbar: Stripe schickt Ereignisse doppelt und in beliebiger Reihenfolge
create function public.apply_subscription(
  p_contract uuid, p_subscription text, p_customer text, p_active boolean,
  p_plan text, p_billing text, p_amount integer, p_period_end timestamptz, p_cancel boolean, p_livemode boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.contracts;
begin
  select * into c from public.contracts where id = p_contract and kind = 'subscription' for update;
  if c.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  -- Noch nicht bezahlt und nicht aktiv: nichts zu tun
  if c.status = 'pending' and not p_active then return; end if;
  update public.contracts set
    -- Ein Widerruf bleibt ein Widerruf, auch wenn Stripe danach das Ende meldet
    status = case when c.status in ('withdrawn', 'refunded') then c.status when p_active then 'paid' else 'ended' end,
    paid_at = coalesce(c.paid_at, now()),
    plan = p_plan, billing = p_billing, amount_cents = p_amount,
    current_period_end = p_period_end, cancel_at_period_end = p_cancel,
    stripe_subscription_id = p_subscription, stripe_customer_id = p_customer, livemode = p_livemode
  where id = c.id;
  delete from public.plan_waitlist where user_id = c.user_id;
  perform public.sync_plan(c.user_id);
end;
$$;

create function public.apply_coin_purchase(p_contract uuid, p_payment_intent text, p_customer text, p_livemode boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.contracts;
begin
  update public.contracts set status = 'paid', paid_at = now(), stripe_payment_intent_id = p_payment_intent,
    stripe_customer_id = p_customer, livemode = p_livemode
    where id = p_contract and kind = 'coins' and status = 'pending' returning * into c;
  if c.id is null then return; end if;
  insert into public.coin_ledger (user_id, delta, reason, ref) values (c.user_id, c.coins, 'purchase', c.id);
end;
$$;

/*
 * Vertrag beenden: 'withdrawn' (Widerruf) oder 'refunded' (Stripe hat erstattet).
 * Liefert, wie viele Münzen noch da waren und zurückgenommen wurden.
 */
create function public.close_contract(p_contract uuid, p_status text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  c public.contracts;
  taken integer := 0;
begin
  if p_status not in ('withdrawn', 'refunded') then raise exception 'invalid_status' using errcode = '22023'; end if;
  select * into c from public.contracts where id = p_contract;
  if c.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  -- Gleiche Sperre wie beim Ausgeben, damit niemand Münzen ausgibt, während sie erstattet werden
  perform pg_advisory_xact_lock(hashtextextended('clippilot_usage:' || c.user_id::text, 0));
  select * into c from public.contracts where id = p_contract for update;
  if c.status in ('withdrawn', 'refunded') then
    return coalesce((select -l.delta from public.coin_ledger l where l.reason = 'revoke' and l.ref = c.id), 0);
  end if;
  if c.kind = 'coins' and c.status = 'paid' then
    taken := greatest(0, least(c.coins, public.coin_balance(c.user_id)));
    if taken > 0 then
      insert into public.coin_ledger (user_id, delta, reason, ref) values (c.user_id, -taken, 'revoke', c.id);
    end if;
  end if;
  update public.contracts set status = p_status where id = c.id;
  perform public.sync_plan(c.user_id);
  return taken;
end;
$$;

-- ---------------------------------------------------------------------------
-- Übersicht für die App
-- ---------------------------------------------------------------------------
create function public.billing_overview() returns jsonb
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
  foreach k in array array['export', 'post', 'preset_video'] loop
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

revoke all on function
  public.coin_balance(uuid), public.current_subscription(uuid), public.usage_window(uuid, text),
  public.usage_count(uuid, text, timestamptz),
  public.consume_usage(uuid, text, text, boolean, numeric, interval), public.refund_usage(uuid, text, text),
  public.start_export(uuid, boolean), public.enforce_export(), public.sync_plan(uuid),
  public.apply_subscription(uuid, text, text, boolean, text, text, integer, timestamptz, boolean, boolean),
  public.apply_coin_purchase(uuid, text, text, boolean), public.close_contract(uuid, text), public.billing_overview()
  from public, anon, authenticated;
grant execute on function
  public.coin_balance(uuid), public.consume_usage(uuid, text, text, boolean, numeric, interval),
  public.refund_usage(uuid, text, text),
  public.apply_subscription(uuid, text, text, boolean, text, text, integer, timestamptz, boolean, boolean),
  public.apply_coin_purchase(uuid, text, text, boolean), public.close_contract(uuid, text)
  to service_role;
grant execute on function public.start_export(uuid, boolean), public.billing_overview() to authenticated;

-- ---------------------------------------------------------------------------
-- Stripe-Schlüssel: den ersten trägt Max in der App ein, den zweiten holt sich die Function selbst
-- ---------------------------------------------------------------------------
alter table public.app_secrets drop constraint app_secrets_name_check;
alter table public.app_secrets add constraint app_secrets_name_check check (name in (
  'gemini_api_key', 'youtube_api_key', 'instagram_app_id', 'instagram_app_secret',
  'tiktok_client_key', 'tiktok_client_secret', 'apify_token', 'pexels_api_key',
  'google_client_id', 'google_client_secret', 'instagram_config_id', 'stripe_secret_key', 'stripe_webhook_secret'
));

create or replace function public.set_app_secret(secret_name text, secret_value text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing uuid;
  vault_name text := 'app:' || secret_name;
  v text := btrim(secret_value);
  -- Die Function „billing“ darf nur das Webhook-Geheimnis ablegen, sonst nur Admins
  from_server boolean := coalesce(auth.role(), '') = 'service_role' and secret_name = 'stripe_webhook_secret';
begin
  if not from_server and not exists (select 1 from public.app_admins where user_id = auth.uid()) then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if secret_name not in ('gemini_api_key', 'youtube_api_key', 'instagram_app_id', 'instagram_app_secret',
                         'tiktok_client_key', 'tiktok_client_secret', 'apify_token', 'pexels_api_key',
                         'google_client_id', 'google_client_secret', 'instagram_config_id',
                         'stripe_secret_key', 'stripe_webhook_secret') then
    raise exception 'unknown_secret' using errcode = '22023';
  end if;
  if v is null or char_length(v) < 4 or char_length(v) > 500 then
    raise exception 'invalid_value' using errcode = '22023';
  end if;
  -- Kein echtes Geld, solange live_allowed aus ist
  if secret_name = 'stripe_secret_key' and v !~ '^(sk|rk)_test_'
     and not (v ~ '^(sk|rk)_live_' and (select live_allowed from public.billing_settings)) then
    raise exception 'stripe_test_only' using errcode = '22023';
  end if;
  select id into existing from vault.secrets where name = vault_name;
  if existing is null then
    perform vault.create_secret(v, vault_name);
  else
    perform vault.update_secret(existing, v);
  end if;
  insert into public.app_secrets (name, hint, updated_at, updated_by)
  values (secret_name, right(v, 4), now(), auth.uid())
  on conflict (name) do update set hint = excluded.hint, updated_at = now(), updated_by = excluded.updated_by;
  -- Neues Stripe-Konto: das alte Webhook-Geheimnis passt nicht mehr
  if secret_name = 'stripe_secret_key' then
    delete from vault.secrets where name = 'app:stripe_webhook_secret';
    delete from public.app_secrets where name = 'stripe_webhook_secret';
  end if;
end;
$$;
grant execute on function public.set_app_secret(text, text) to service_role;
