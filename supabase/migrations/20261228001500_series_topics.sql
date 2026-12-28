-- Themenvorrat und Skripte für den Autopiloten (D-086). Rein ergänzend zu 20261227211440_series.
-- Weg eines Themas: gefunden (proposed) → Zahlen an der Quelle nachgelesen → freigegeben (verified) → Skript → Folge (used).

alter table public.series_topics
  -- {motif, unit, question: {de, en}, restLabel?: {de, en}}
  add column brief jsonb not null default '{}'::jsonb check (jsonb_typeof(brief) = 'object'),
  -- Wann die Quellen automatisch nachgelesen wurden; das Ergebnis steht je Zahl in facts[].check
  add column checked_at timestamptz,
  add column attempts smallint not null default 0,
  add column claimed_at timestamptz,
  add column error text;
create index series_topics_open_idx on public.series_topics (series_id, status);

alter table public.series
  add column topics_searched_at timestamptz,
  -- So viele Folgen liegen höchstens fertig oder in Arbeit
  add column stock smallint not null default 5 check (stock between 1 and 10);

-- Fertig oder in Arbeit, noch nicht veröffentlicht
create function public.series_stock(p_series uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.episodes e
  where e.series_id = p_series and e.status in ('producing', 'review', 'approved', 'scheduled', 'failed');
$$;

-- Welche Arbeit am Themenvorrat gerade ansteht. Gleiche Bedingungen für das Anstoßen und das Übernehmen.
create function public.series_topic_work()
returns table (kind text, series_id uuid, topic_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  -- Ein Skript nach dem anderen, sonst kennt das zweite die Abfolge des ersten nicht
  (select 'script', s.id, t.id
    from public.series s
    join public.series_topics t on t.series_id = s.id and t.status = 'verified' and t.attempts < 3
      and (t.claimed_at is null or t.claimed_at < now() - interval '30 minutes')
    where s.active and public.series_stock(s.id) < s.stock
      and not exists (select 1 from public.series_topics o
        where o.series_id = s.id and o.status = 'verified' and o.claimed_at > now() - interval '10 minutes')
    order by t.created_at limit 1)
  union all
  (select 'check', t.series_id, t.id
    from public.series_topics t join public.series s on s.id = t.series_id and s.active
    where t.status = 'proposed' and t.checked_at is null and t.attempts < 3
      and (t.claimed_at is null or t.claimed_at < now() - interval '10 minutes')
    order by t.created_at limit 1)
  union all
  (select 'search', s.id, null
    from public.series s
    where s.active and (s.topics_searched_at is null or s.topics_searched_at < now() - interval '20 hours')
      and (select count(*) from public.series_topics t where t.series_id = s.id and t.status in ('proposed', 'verified')) < 10
    order by s.topics_searched_at nulls first limit 1);
$$;

-- Übernimmt höchstens eine Arbeit
create function public.claim_series_topic_work()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  w record;
  s public.series;
begin
  perform pg_advisory_xact_lock(hashtext('clippilot_series'));
  select * into w from public.series_topic_work() limit 1;
  if w.kind is null then
    return null;
  end if;
  select * into s from public.series where id = w.series_id;
  if w.kind = 'search' then
    update public.series set topics_searched_at = now() where id = s.id;
  else
    update public.series_topics set claimed_at = now(), attempts = attempts + 1, error = null where id = w.topic_id;
  end if;
  return jsonb_build_object(
    'kind', w.kind, 'seriesId', s.id, 'number', s.next_number,
    'topic', (select jsonb_build_object('id', t.id, 'title', t.title, 'brief', t.brief, 'facts', t.facts)
      from public.series_topics t where t.id = w.topic_id),
    -- Damit sich nichts wiederholt: alle bisherigen Themen, auch abgelehnte, und die Regie der letzten Folge
    'known', (select coalesce(jsonb_agg(x.title), '[]') from (
      select t.title from public.series_topics t where t.series_id = s.id
      union select e.title from public.episodes e where e.series_id = s.id) x),
    'lastDirection', (select e.direction from public.episodes e where e.series_id = s.id order by e.number desc limit 1));
end;
$$;

create function public.save_topic_check(p_topic uuid, p_facts jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.series_topics set facts = p_facts, checked_at = now(), claimed_at = null, attempts = 0
    where id = p_topic and status = 'proposed';
$$;

create function public.fail_topic_work(p_topic uuid, p_error text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.series_topics set error = left(p_error, 500) where id = p_topic;
$$;

-- Neue Vorschläge. Sie landen immer als „proposed“, nie direkt in der Produktion.
create function public.propose_topics(p_series uuid, p_topics jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  insert into public.series_topics (user_id, series_id, title, facts, brief)
    select distinct on (lower(x ->> 'title')) s.user_id, s.id, x ->> 'title', x -> 'facts', x -> 'brief'
    from public.series s cross join jsonb_array_elements(p_topics) with ordinality as p(x, pos)
    where s.id = p_series
      and not exists (select 1 from public.series_topics t where t.series_id = s.id and lower(t.title) = lower(x ->> 'title'))
    order by lower(x ->> 'title'), pos;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Skript steht: Folge anlegen. Nur aus einem freigegebenen Thema und nur einmal.
create function public.save_series_script(p_topic uuid, p_title text, p_script jsonb, p_direction jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.series_topics;
begin
  select * into t from public.series_topics where id = p_topic and status = 'verified' for update;
  if t.id is null then
    return null;
  end if;
  if (select s.next_number from public.series s where s.id = t.series_id) <> (p_script ->> 'nummer')::integer then
    raise exception 'number_taken' using errcode = '40001';
  end if;
  return public.create_episode(t.series_id, t.id, p_title, p_script, p_direction);
end;
$$;

-- Freigeben oder ablehnen in der App. Ohne nachgelesene Quellen geht keine Freigabe.
create function public.decide_topic(p_topic uuid, p_action text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.series_topics;
begin
  select * into t from public.series_topics where id = p_topic and user_id = auth.uid() for update;
  if t.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if t.status = 'used' then
    raise exception 'too_late' using errcode = '22023';
  end if;
  if p_action = 'approve' then
    if t.checked_at is null or jsonb_array_length(t.facts) = 0 or exists (
      select 1 from jsonb_array_elements(t.facts) f where coalesce(f ->> 'check', 'missing') not in ('found', 'unreadable')) then
      raise exception 'not_checked' using errcode = '22023';
    end if;
    update public.series_topics set status = 'verified', attempts = 0, claimed_at = null, error = null where id = t.id;
  elsif p_action = 'reject' then
    update public.series_topics set status = 'rejected' where id = t.id;
  else
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  return (select status from public.series_topics where id = t.id);
end;
$$;

-- Erinnerung bei weniger als sieben geprüften Themen, höchstens einmal je Woche und Serie
alter function public.due_series_notifications(timestamptz) rename to due_episode_notifications;
create function public.due_series_notifications(p_now timestamptz default now())
returns table (user_id uuid, kind text, ref text, data jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.due_episode_notifications(p_now)
  union all
  select s.user_id, 'series', s.id || ':topics:' || to_char(p_now at time zone s.timezone, 'IYYY-IW'),
    jsonb_build_object('status', 'topics', 'title', b.name, 'count', n.verified)
  from public.series s
  join public.brands b on b.id = s.brand_id
  cross join lateral (
    select count(*) as verified from public.series_topics t where t.series_id = s.id and t.status = 'verified') n
  where s.active and n.verified < 7
    and extract(hour from p_now at time zone s.timezone) between 9 and 19;
$$;

-- Wie bisher, ruft die Function jetzt auch für Themen und Skripte
create or replace function public.invoke_series()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_url text;
  secret text;
begin
  perform public.advance_series();
  if not exists (
    select 1 from public.episode_variants v
    join public.episodes e on e.id = v.episode_id and e.status = 'producing'
    join public.series s on s.id = e.series_id and s.active
    where v.status = 'queued' or (v.status = 'voicing' and v.updated_at < now() - interval '10 minutes')
  ) and not exists (select 1 from public.expired_series_files())
    and not exists (select 1 from public.series_topic_work()) then
    return false;
  end if;
  select decrypted_secret into base_url from vault.decrypted_secrets where name = 'clippilot_functions_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'clippilot_cron_secret';
  if base_url is null or secret is null then
    raise notice 'clippilot_functions_url oder clippilot_cron_secret fehlt im Vault – übersprungen';
    return false;
  end if;
  perform net.http_post(
    url := rtrim(base_url, '/') || '/series',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  );
  return true;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'series_stock(uuid)', 'series_topic_work()', 'claim_series_topic_work()', 'save_topic_check(uuid, jsonb)', 'fail_topic_work(uuid, text)',
    'propose_topics(uuid, jsonb)', 'save_series_script(uuid, text, jsonb, jsonb)', 'due_series_notifications(timestamptz)'
  ] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
  revoke all on function public.decide_topic(uuid, text) from public, anon;
  grant execute on function public.decide_topic(uuid, text) to authenticated;
end $$;
