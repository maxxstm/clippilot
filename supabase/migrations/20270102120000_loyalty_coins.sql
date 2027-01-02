-- Treue-Münzen (D-145): Jedes bezahlte Abo bekommt jeden Monat Münzen, je länger, desto mehr.
-- Geschenkte Münzen gelten, solange das Abo läuft; gekaufte verfallen nie und werden zuletzt ausgegeben.

-- Münzen im 1., 2., 3. … bezahlten Monat; der letzte Wert gilt danach weiter. Dieselben Zahlen zeigt die App.
alter table public.billing_settings add column loyalty_coins jsonb not null default '{
  "creator": [60, 100, 140, 145, 150, 155, 160, 165, 170, 175, 180, 185, 190, 195, 200],
  "autopilot": [160, 260, 360, 370, 380, 390, 400, 410, 420, 430, 440, 450, 460, 470, 480]
}'::jsonb;

-- Ist der laufende Zeitraum wirklich bezahlt? Nicht im Testzeitraum und nicht bei offener Rechnung.
alter table public.contracts add column paid_up boolean not null default false;
update public.contracts set paid_up = true where kind = 'subscription' and status = 'paid';

alter table public.coin_ledger drop constraint coin_ledger_reason_check;
alter table public.coin_ledger add constraint coin_ledger_reason_check
  check (reason in ('purchase', 'spend', 'return', 'revoke', 'loyalty', 'expire'));

-- Stand der Treue je Konto, solange ein Abo läuft
create table public.loyalty (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Bisher gutgeschriebene Monate ohne Unterbrechung
  level integer not null check (level > 0),
  started_at timestamptz not null,
  -- Jahresabo: nächste Gutschrift. Monatsabo: Ende des Zeitraums, für den schon gutgeschrieben ist
  next_at timestamptz not null
);
alter table public.loyalty enable row level security;
revoke all on public.loyalty from anon, authenticated;
grant all on public.loyalty to service_role;

-- Wie viele der vorhandenen Münzen geschenkt sind. Ausgegeben werden geschenkte zuerst.
create function public.gift_coins(uid uuid) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare
  l public.coin_ledger;
  gift integer := 0;
  part integer;
  -- Anteil geschenkter Münzen je Ausgabe, damit eine Rückgabe sie wieder als geschenkt führt
  spent jsonb := '{}'::jsonb;
begin
  for l in select * from public.coin_ledger where user_id = uid order by id loop
    if l.reason in ('loyalty', 'expire') then
      gift := gift + l.delta;
    elsif l.reason = 'spend' then
      part := least(gift, -l.delta);
      gift := gift - part;
      spent := spent || jsonb_build_object(l.ref::text, part);
    elsif l.reason = 'return' then
      gift := gift + coalesce((spent ->> l.ref::text)::integer, 0);
    end if;
  end loop;
  return greatest(0, gift);
end;
$$;

create function public.loyalty_amount(p_plan text, p_level integer) returns integer
language sql stable security definer set search_path = '' as $$
  select (s.loyalty_coins -> p_plan ->> (least(p_level, jsonb_array_length(s.loyalty_coins -> p_plan)) - 1))::integer
  from public.billing_settings s;
$$;

-- Fällige Gutschrift buchen. Mehrfach aufrufbar; versäumte Monate werden nicht nachgeholt.
create function public.grant_due_coins(uid uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  sub public.contracts;
  state public.loyalty;
  months integer;
  upcoming timestamptz;
  amount integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('clippilot_usage:' || uid::text, 0));
  sub := public.current_subscription(uid);
  if sub.id is null or not sub.paid_up or sub.current_period_end <= now() then return 0; end if;
  select * into state from public.loyalty where user_id = uid;
  if state.user_id is null then
    state := (uid, 1, now(), case when sub.billing = 'monthly' then sub.current_period_end else now() + interval '1 month' end);
  else
    if sub.billing = 'monthly' then
      -- Ein neuer Zeitraum ist bezahlt
      if sub.current_period_end <= state.next_at then return 0; end if;
      upcoming := sub.current_period_end;
    else
      if state.next_at > now() then return 0; end if;
      months := 1;
      while state.started_at + make_interval(months => months) <= now() loop months := months + 1; end loop;
      upcoming := state.started_at + make_interval(months => months);
    end if;
    state.level := state.level + 1;
    state.next_at := upcoming;
  end if;
  insert into public.loyalty (user_id, level, started_at, next_at)
    values (state.user_id, state.level, state.started_at, state.next_at)
    on conflict (user_id) do update set level = excluded.level, next_at = excluded.next_at;
  amount := public.loyalty_amount(sub.plan, state.level);
  if coalesce(amount, 0) <= 0 then return 0; end if;
  insert into public.coin_ledger (user_id, delta, reason, ref)
    values (uid, amount, 'loyalty', md5(uid::text || state.started_at::text || state.level)::uuid);
  return amount;
end;
$$;

-- Für die Jahresabos: einmal pro Stunde alle fälligen Gutschriften
create function public.grant_all_due_coins() returns void
language sql security definer set search_path = '' as $$
  select public.grant_due_coins(c.user_id)
  from (select distinct user_id from public.contracts where kind = 'subscription' and status = 'paid' and paid_up) c;
$$;
select cron.schedule('clippilot-loyalty-coins', '11 * * * *', 'select public.grant_all_due_coins()');

-- Ohne Abo verfallen die geschenkten Münzen, und die Treue fängt neu an
create or replace function public.sync_plan(uid uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  next_plan text := coalesce((public.current_subscription(uid)).plan, 'free');
  gift integer;
begin
  update public.profiles set plan = next_plan where user_id = uid and plan is distinct from next_plan;
  if next_plan = 'free' then
    perform pg_advisory_xact_lock(hashtextextended('clippilot_usage:' || uid::text, 0));
    delete from public.loyalty where user_id = uid;
    gift := public.gift_coins(uid);
    if gift > 0 then
      insert into public.coin_ledger (user_id, delta, reason, ref) values (uid, -gift, 'expire', gen_random_uuid());
    end if;
  end if;
  return next_plan;
end;
$$;

-- p_paid_up null = unverändert (Antworten von Stripe ohne Rechnung)
drop function public.apply_subscription(uuid, text, text, boolean, text, text, integer, timestamptz, boolean, boolean);
create function public.apply_subscription(
  p_contract uuid, p_subscription text, p_customer text, p_active boolean,
  p_plan text, p_billing text, p_amount integer, p_period_end timestamptz, p_cancel boolean, p_livemode boolean,
  p_paid_up boolean default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.contracts;
begin
  select * into c from public.contracts where id = p_contract and kind = 'subscription';
  if c.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  -- Erst die Münz-Sperre, dann die Zeile, wie in close_contract
  perform pg_advisory_xact_lock(hashtextextended('clippilot_usage:' || c.user_id::text, 0));
  select * into c from public.contracts where id = p_contract for update;
  -- Noch nicht bezahlt und nicht aktiv: nichts zu tun
  if c.status = 'pending' and not p_active then return; end if;
  update public.contracts set
    -- Ein Widerruf bleibt ein Widerruf, auch wenn Stripe danach das Ende meldet
    status = case when c.status in ('withdrawn', 'refunded') then c.status when p_active then 'paid' else 'ended' end,
    paid_at = coalesce(c.paid_at, now()),
    plan = p_plan, billing = p_billing, amount_cents = p_amount,
    current_period_end = p_period_end, cancel_at_period_end = p_cancel,
    stripe_subscription_id = p_subscription, stripe_customer_id = p_customer, livemode = p_livemode,
    paid_up = coalesce(p_paid_up, c.paid_up)
  where id = c.id;
  delete from public.plan_waitlist where user_id = c.user_id;
  perform public.sync_plan(c.user_id);
  perform public.grant_due_coins(c.user_id);
end;
$$;

-- Geschenkte Münzen werden beim Widerruf eines Münzpakets nie mit erstattet
create or replace function public.close_contract(p_contract uuid, p_status text) returns integer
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
    taken := greatest(0, least(c.coins, public.coin_balance(c.user_id) - public.gift_coins(c.user_id)));
    if taken > 0 then
      insert into public.coin_ledger (user_id, delta, reason, ref) values (c.user_id, -taken, 'revoke', c.id);
    end if;
  end if;
  update public.contracts set status = p_status where id = c.id;
  perform public.sync_plan(c.user_id);
  return taken;
end;
$$;

-- Übersicht für die App: jetzt mit Treue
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
  state public.loyalty;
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
  select * into state from public.loyalty where user_id = uid;
  return jsonb_build_object(
    'plan', plan_row.id,
    'enforced', s.limits_enforced and not admin,
    'canBuy', exists (select 1 from public.app_secrets a where a.name = 'stripe_secret_key') and (s.sales_open or admin),
    'test', not s.live_allowed,
    'coins', public.coin_balance(uid),
    'usage', usage,
    -- level 0: noch keine Abbuchung (Testzeitraum)
    'loyalty', case when sub.id is null then null else jsonb_build_object(
      'level', coalesce(state.level, 0),
      'nextAt', case when sub.billing = 'yearly' then coalesce(state.next_at, sub.current_period_end)
                     else sub.current_period_end end,
      'nextCoins', public.loyalty_amount(sub.plan, coalesce(state.level, 0) + 1)) end,
    'subscription', case when sub.id is null then null else jsonb_build_object(
      'id', sub.id, 'plan', sub.plan, 'billing', sub.billing, 'amount', sub.amount_cents,
      'periodEnd', sub.current_period_end, 'cancels', sub.cancel_at_period_end) end);
end;
$$;

revoke all on function public.gift_coins(uuid), public.loyalty_amount(text, integer), public.grant_due_coins(uuid),
  public.grant_all_due_coins(),
  public.apply_subscription(uuid, text, text, boolean, text, text, integer, timestamptz, boolean, boolean, boolean)
  from public, anon, authenticated;
grant execute on function public.grant_due_coins(uuid), public.grant_all_due_coins(),
  public.apply_subscription(uuid, text, text, boolean, text, text, integer, timestamptz, boolean, boolean, boolean)
  to service_role;

-- Wer schon ein Abo hat, bekommt den ersten Monat sofort
select public.grant_all_due_coins();
