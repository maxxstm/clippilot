-- Render-Dienst (D-077): Ein Rechner des Nutzers holt sich Aufträge mit einem eigenen Schlüssel.
-- Rein ergänzend; Browser-Aufträge laufen unverändert.

-- ---------------------------------------------------------------------------
-- api_keys: eigener Scope und einfache Bremse
-- ---------------------------------------------------------------------------
alter table public.api_keys drop constraint api_keys_scopes_check;
alter table public.api_keys add constraint api_keys_scopes_check check (
  scopes <@ array['footage:read', 'projects:write', 'renders:write', 'posts:write', 'posts:read', 'ideas:read', 'renders:work']::text[]
);
alter table public.api_keys
  add column window_started_at timestamptz,
  add column window_calls integer not null default 0;

-- Prüft Schlüssel, Scope und Tempo in einem Schritt. Kein Treffer = keine Zeile.
create function public.use_api_key(p_hash text, p_scope text, p_per_minute integer default 120)
returns table (key_id uuid, owner_id uuid, allowed boolean)
language sql
security definer
set search_path = ''
as $$
  update public.api_keys k
  set last_used_at = now(),
      window_calls = case when k.window_started_at > now() - interval '1 minute' then k.window_calls + 1 else 1 end,
      window_started_at = case when k.window_started_at > now() - interval '1 minute' then k.window_started_at else now() end
  where k.key_hash = p_hash and k.revoked_at is null and p_scope = any (k.scopes)
  returning k.id, k.user_id, k.window_calls <= p_per_minute;
$$;

-- ---------------------------------------------------------------------------
-- render_jobs: Eingabe, Versuche und Leihfrist
-- ---------------------------------------------------------------------------
alter table public.render_jobs
  add column input jsonb check (input is null or (jsonb_typeof(input) = 'object' and octet_length(input::text) <= 200000)),
  add column attempts smallint not null default 0 check (attempts >= 0),
  add column not_before timestamptz,
  add column lease_token uuid,
  add column lease_until timestamptz,
  add column worker text check (char_length(worker) <= 80),
  add column report jsonb;
create index render_jobs_server_idx on public.render_jobs (user_id, created_at)
  where engine = 'server' and status in ('queued', 'processing');

-- Nächster Auftrag für einen Rechner. Abgelaufene Leihen sind wieder frei; startet derselbe
-- Rechner neu, bekommt er seinen eigenen Auftrag sofort zurück. Höchstens drei Versuche.
create function public.claim_render_job(p_user uuid, p_worker text, p_lease_seconds integer default 180)
returns setof public.render_jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  job public.render_jobs;
begin
  with dead as (
    update public.render_jobs j
    set status = 'failed',
        lease_token = null,
        lease_until = null,
        error = coalesce(j.error, 'Der Rechner hat dreimal nicht zu Ende gerechnet.')
    where j.user_id = p_user and j.engine = 'server' and j.status = 'processing' and j.attempts >= 3
      and (j.lease_until < now() or j.worker = p_worker)
    returning j.project_id
  )
  update public.projects p set status = 'failed' from dead where p.id = dead.project_id;

  select * into job
  from public.render_jobs j
  where j.user_id = p_user and j.engine = 'server' and j.input is not null and j.attempts < 3
    and (
      (j.status = 'queued' and coalesce(j.not_before, '-infinity') <= now())
      or (j.status = 'processing' and (j.lease_until < now() or j.worker = p_worker))
    )
  order by j.created_at
  limit 1
  for update skip locked;
  if not found then
    return;
  end if;

  update public.projects set status = 'rendering' where id = job.project_id;
  return query
    update public.render_jobs j
    set status = 'processing',
        progress = 0,
        attempts = j.attempts + 1,
        worker = p_worker,
        lease_token = gen_random_uuid(),
        lease_until = now() + make_interval(secs => p_lease_seconds)
    where j.id = job.id
    returning j.*;
end;
$$;

-- Lebenszeichen: verlängert die Leihe. false = der Auftrag gehört inzwischen jemand anderem.
create function public.touch_render_job(p_user uuid, p_job uuid, p_token uuid, p_progress integer, p_lease_seconds integer default 180)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.render_jobs
  set progress = least(99, greatest(progress, p_progress)),
      lease_until = now() + make_interval(secs => p_lease_seconds)
  where id = p_job and user_id = p_user and status = 'processing' and lease_token = p_token;
  return found;
end;
$$;

-- Fertig. Eine wiederholte Meldung mit demselben Token gilt als Erfolg.
create function public.finish_render_job(p_user uuid, p_job uuid, p_token uuid, p_path text, p_report jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  project uuid;
begin
  update public.render_jobs
  set status = 'done', progress = 100, output_path = p_path, report = p_report, error = null, lease_until = null
  where id = p_job and user_id = p_user and status = 'processing' and lease_token = p_token
  returning project_id into project;
  if project is null then
    return exists (
      select 1 from public.render_jobs
      where id = p_job and user_id = p_user and status = 'done' and lease_token = p_token
    );
  end if;
  update public.projects
  set status = 'ready', output_path = p_path, rendered_at = now()
  where id = project and user_id = p_user;
  return true;
end;
$$;

-- Fehler: erneut einreihen (mit Abstand) oder endgültig scheitern. Liefert den neuen Status.
create function public.fail_render_job(p_user uuid, p_job uuid, p_token uuid, p_error text, p_retry boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  job public.render_jobs;
begin
  update public.render_jobs
  set status = case when p_retry and attempts < 3 then 'queued' else 'failed' end,
      not_before = now() + attempts * interval '2 minutes',
      error = left(p_error, 500),
      lease_token = null,
      lease_until = null
  where id = p_job and user_id = p_user and status = 'processing' and lease_token = p_token
  returning * into job;
  if job.id is null then
    return null;
  end if;
  if job.status = 'failed' then
    update public.projects set status = 'failed' where id = job.project_id;
  end if;
  return job.status;
end;
$$;

revoke all on function public.use_api_key(text, text, integer) from public, anon, authenticated;
revoke all on function public.claim_render_job(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.touch_render_job(uuid, uuid, uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.finish_render_job(uuid, uuid, uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.fail_render_job(uuid, uuid, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.use_api_key(text, text, integer) to service_role;
grant execute on function public.claim_render_job(uuid, text, integer) to service_role;
grant execute on function public.touch_render_job(uuid, uuid, uuid, integer, integer) to service_role;
grant execute on function public.finish_render_job(uuid, uuid, uuid, text, jsonb) to service_role;
grant execute on function public.fail_render_job(uuid, uuid, uuid, text, boolean) to service_role;
