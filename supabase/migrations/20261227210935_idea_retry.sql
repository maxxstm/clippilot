-- Beispiel-Ideen nachholen, wenn die KI beim Erstellen überlastet war (D-080).
-- Die Function wird nur gerufen, wenn heute wirklich etwas wartet: in der ersten halben Stunde alle 5 Minuten,
-- bis 3 Stunden alle 15 Minuten, danach stündlich bis Tagesende.
create function public.idea_retry_due(at timestamptz default now())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.daily_ideas i
    join public.brands b on b.id = i.brand_id and not b.is_demo
    where i.source = 'daily'
      and i.generator = 'demo-fallback'
      and i.status = 'new'
      and i.idea_date = (at at time zone 'Europe/Berlin')::date
      -- der erste Lauf soll fertig sein
      and i.created_at < at - interval '2 minutes'
      and (
        i.created_at > at - interval '30 minutes'
        or (i.created_at > at - interval '3 hours' and extract(minute from at)::int % 15 < 5)
        or extract(minute from at) < 5
      )
  );
$$;
revoke all on function public.idea_retry_due(timestamptz) from public, anon, authenticated;

create function public.invoke_idea_retry()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_url text;
  secret text;
begin
  if not public.idea_retry_due() then
    return false;
  end if;
  select decrypted_secret into base_url from vault.decrypted_secrets where name = 'clippilot_functions_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'clippilot_cron_secret';
  if base_url is null or secret is null then
    raise notice 'clippilot_functions_url oder clippilot_cron_secret fehlt im Vault – übersprungen';
    return false;
  end if;
  perform net.http_post(
    url := rtrim(base_url, '/') || '/generate-daily-ideas',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    body := jsonb_build_object('mode', 'retry'),
    timeout_milliseconds := 150000
  );
  return true;
end;
$$;
revoke all on function public.invoke_idea_retry() from public, anon, authenticated;

select cron.schedule('clippilot-idea-retry', '*/5 * * * *', 'select public.invoke_idea_retry()');
