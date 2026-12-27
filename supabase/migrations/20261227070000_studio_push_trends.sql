-- Erinnerungen aufs Handy (Web Push, D-070) und Trends nur noch mit bewiesenen Zahlen (D-068)

-- ---------------------------------------------------------------------------
-- Welche Erinnerungen ein Nutzer möchte
-- ---------------------------------------------------------------------------
create table public.notification_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  ideas boolean not null default true,
  plan boolean not null default true,
  posts boolean not null default true,
  evening boolean not null default true,
  morning_time time not null default '08:00',
  evening_time time not null default '19:00',
  language text not null default 'de' check (language in ('de', 'en')),
  updated_at timestamptz not null default now()
);
create trigger set_updated_at before update on public.notification_settings
  for each row execute function public.set_updated_at();
alter table public.notification_settings enable row level security;
revoke all on public.notification_settings from anon, authenticated;
grant select, insert, update on public.notification_settings to authenticated;
grant all on public.notification_settings to service_role;
create policy "notification_settings_own" on public.notification_settings
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Geräte, die Erinnerungen bekommen. Ein Gerät gehört immer nur dem Konto, das dort angemeldet ist.
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Nur echte Push-Dienste, damit der Server nie an beliebige Adressen sendet
  endpoint text not null unique check (
    char_length(endpoint) <= 1000
    and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'
  ),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;
create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()));

create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_language text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  -- Höchstens zehn Geräte, das älteste macht Platz
  delete from public.push_subscriptions where id in (
    select id from public.push_subscriptions where user_id = uid order by created_at desc offset 9
  );
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (uid, p_endpoint, p_p256dh, p_auth);
  insert into public.notification_settings (user_id, language)
    values (uid, case when p_language = 'en' then 'en' else 'de' end)
    on conflict (user_id) do update set language = excluded.language;
end;
$$;
revoke all on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Was schon verschickt wurde: jede Erinnerung genau einmal
-- ---------------------------------------------------------------------------
create table public.notification_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('ideas', 'plan', 'post', 'evening', 'test')),
  ref text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, kind, ref)
);
create index notification_log_sent_idx on public.notification_log (sent_at);
alter table public.notification_log enable row level security;
revoke all on public.notification_log from anon, authenticated;
grant all on public.notification_log to service_role;

-- Alle Erinnerungen, die jetzt dran und noch nicht verschickt sind (Uhrzeiten in deutscher Zeit).
create function public.due_notifications(p_now timestamptz default now())
returns table (user_id uuid, kind text, ref text, language text, data jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  with clock as (
    select p_now at time zone 'Europe/Berlin' as local, (p_now at time zone 'Europe/Berlin')::date as today
  ),
  people as (
    select s.*, c.local, c.today, p.active_brand_id
    from public.notification_settings s
    cross join clock c
    join public.profiles p on p.user_id = s.user_id
    where exists (select 1 from public.push_subscriptions x where x.user_id = s.user_id)
  ),
  posted as (
    select distinct p.user_id from public.posts p, clock c
    where p.status = 'published' and (p.published_at at time zone 'Europe/Berlin')::date = c.today
  ),
  due as (
    -- Morgens: die Ideen des Tages
    select s.user_id, 'ideas' as kind, s.today::text as ref, s.language,
      jsonb_build_object('title', i.title, 'count', i.total) as data
    from people s
    join lateral (
      select d.title, count(*) over () as total from public.daily_ideas d
      where d.brand_id = s.active_brand_id and d.idea_date = s.today and d.source = 'daily' and d.status = 'new'
      order by d.position limit 1
    ) i on true
    where s.ideas and s.local between s.today + s.morning_time and s.today + s.morning_time + interval '3 hours'

    union all
    -- Kalender: mit Uhrzeit eine halbe Stunde vorher, ohne Uhrzeit morgens
    select s.user_id, 'plan', c.id || ':' || c.planned_on || ':' || coalesce(c.planned_time::text, ''), s.language,
      jsonb_build_object('title', c.title, 'time', to_char(c.planned_time, 'HH24:MI'))
    from people s
    join public.content_plan c on c.user_id = s.user_id and c.planned_on = s.today and c.done_at is null
    where s.plan and case
      when c.planned_time is null
        then s.local between s.today + s.morning_time and s.today + s.morning_time + interval '3 hours'
      else s.local between s.today + c.planned_time - interval '30 minutes' and s.today + c.planned_time
    end

    union all
    -- Automatische Beiträge: online, wartet als Entwurf oder fehlgeschlagen
    select s.user_id, 'post', p.id || ':' || p.status, s.language,
      jsonb_build_object('status', p.status, 'platform', p.platform, 'error', left(p.error, 120),
        'title', (select j.title from public.projects j where j.id = p.project_id))
    from people s
    join public.posts p on p.user_id = s.user_id and p.method = 'api' and p.scheduled_at is not null
      and p.status in ('published', 'failed', 'draft') and p.updated_at > p_now - interval '2 hours'
    where s.posts

    union all
    -- Abends: heute noch nichts gepostet, aber eine Idee oder ein Eintrag liegt bereit
    select s.user_id, 'evening', s.today::text, s.language, jsonb_build_object('title', o.title)
    from people s
    join lateral (
      select x.title from (
        select c.title, 0 as rank from public.content_plan c
          where c.user_id = s.user_id and c.planned_on = s.today and c.done_at is null
        union all
        select d.title, case d.status when 'accepted' then 1 else 2 end from public.daily_ideas d
          where d.brand_id = s.active_brand_id and d.idea_date = s.today and d.status in ('new', 'accepted')
      ) x order by x.rank limit 1
    ) o on true
    where s.evening and s.local between s.today + s.evening_time and s.today + s.evening_time + interval '2 hours'
      and s.user_id not in (select posted.user_id from posted)
      and not exists (select 1 from public.posts p where p.user_id = s.user_id and p.status in ('planned', 'scheduled')
        and (p.scheduled_at at time zone 'Europe/Berlin')::date = s.today)
  )
  select d.user_id, d.kind, d.ref, d.language, d.data from due d
  where not exists (
    select 1 from public.notification_log l where l.user_id = d.user_id and l.kind = d.kind and l.ref = d.ref
  );
$$;
revoke all on function public.due_notifications(timestamptz) from public, anon, authenticated;
grant execute on function public.due_notifications(timestamptz) to service_role;

-- Übernimmt fällige Erinnerungen zum Verschicken; parallele Läufe bekommen nie dieselbe.
create function public.claim_notifications(p_limit integer)
returns table (user_id uuid, kind text, ref text, language text, data jsonb)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  delete from public.notification_log where sent_at < now() - interval '30 days';
  return query
    with due as materialized (select * from public.due_notifications() limit p_limit),
    taken as (
      insert into public.notification_log (user_id, kind, ref) select d.user_id, d.kind, d.ref from due d
      on conflict do nothing returning user_id, kind, ref
    )
    select d.user_id, d.kind, d.ref, d.language, d.data
    from due d join taken t on t.user_id = d.user_id and t.kind = d.kind and t.ref = d.ref;
end;
$$;
revoke all on function public.claim_notifications(integer) from public, anon, authenticated;
grant execute on function public.claim_notifications(integer) to service_role;

-- Schlüsselpaar des Servers (VAPID): einmal erzeugt, danach immer dasselbe. Der private Teil bleibt im Vault.
create function public.ensure_push_keys(p_public text, p_private text)
returns table (public_key text, private_key text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('clippilot_push_keys'));
  if not exists (select 1 from vault.secrets where name = 'clippilot_push_private') then
    if p_public is null or p_private is null then
      return;
    end if;
    perform vault.create_secret(p_public, 'clippilot_push_public');
    perform vault.create_secret(p_private, 'clippilot_push_private');
  end if;
  return query select
    (select decrypted_secret from vault.decrypted_secrets where name = 'clippilot_push_public'),
    (select decrypted_secret from vault.decrypted_secrets where name = 'clippilot_push_private');
end;
$$;
revoke all on function public.ensure_push_keys(text, text) from public, anon, authenticated;
grant execute on function public.ensure_push_keys(text, text) to service_role;

-- Alle fünf Minuten nachsehen; die Function wird nur gerufen, wenn wirklich etwas ansteht
create function public.invoke_notifications()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_url text;
  secret text;
begin
  if not exists (select 1 from public.due_notifications()) then
    return false;
  end if;
  select decrypted_secret into base_url from vault.decrypted_secrets where name = 'clippilot_functions_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'clippilot_cron_secret';
  if base_url is null or secret is null then
    raise notice 'clippilot_functions_url oder clippilot_cron_secret fehlt im Vault – übersprungen';
    return false;
  end if;
  perform net.http_post(
    url := rtrim(base_url, '/') || '/notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    body := jsonb_build_object('action', 'due'),
    timeout_milliseconds := 60000
  );
  return true;
end;
$$;
revoke all on function public.invoke_notifications() from public, anon, authenticated;
select cron.schedule('clippilot-notifications', '*/5 * * * *', 'select public.invoke_notifications()');

-- ---------------------------------------------------------------------------
-- Trends: alte Treffer ohne beweisbare Reichweite entfernen (Grenzen wie in apifySource.ts)
-- ---------------------------------------------------------------------------
delete from public.trend_reels
  where not (
    case when like_count is null then coalesce(view_count, 0) >= 500000
         else like_count >= 10000 and (view_count is null or view_count >= 100000) end
  );
