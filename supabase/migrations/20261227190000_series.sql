-- Autopilot für Vorlagen (D-078): Serie → Folge → Fassung je Sprache → Video → geplanter Beitrag.
-- Rein ergänzend. Der Ablauf steckt in advance_series(); jeder Schritt läuft genau einmal.

create table public.format_templates (
  id text primary key check (id ~ '^[a-z_]{3,40}$'),
  version integer not null default 1,
  -- Vorerst nur für den Betreiber (Max, 2026-12-27)
  admin_only boolean not null default true,
  languages text[] not null default '{de,en}',
  -- Auswahl der Stimmen, die erste ist voreingestellt: [{id, roles: {Rolle im Skript: {voice, style?}}}]
  voices jsonb not null default '[]'::jsonb check (jsonb_typeof(voices) = 'array'),
  -- Musterfolge je Sprache: Pfad im Bucket renders
  samples jsonb not null default '{}'::jsonb check (jsonb_typeof(samples) = 'object')
);
alter table public.format_templates enable row level security;
revoke all on public.format_templates from anon, authenticated;
grant select on public.format_templates to authenticated;
grant all on public.format_templates to service_role;
create policy "format_templates_select" on public.format_templates for select to authenticated
  using (not admin_only or exists (select 1 from public.app_admins a where a.user_id = (select auth.uid())));
insert into public.format_templates (id, voices) values (
  'follow_the_money',
  '[{"id": "a", "roles": {"erzaehler": {"voice": "Zubenelgenubi"}, "muenze": {"voice": "Leda"}}}]'
);

create table public.series (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  brand_id uuid not null,
  template_id text not null references public.format_templates (id),
  active boolean not null default true,
  mode text not null default 'review' check (mode in ('review', 'auto')),
  post_time time not null default '18:00',
  timezone text not null default 'Europe/Berlin',
  -- 1 = Montag … 7 = Sonntag
  weekdays smallint[] not null check (cardinality(weekdays) between 1 and 7 and weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  next_number integer not null default 1 check (next_number > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (brand_id, template_id),
  foreign key (brand_id, user_id) references public.brands (id, user_id) on delete cascade
);
create table public.series_channels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  series_id uuid not null,
  language text not null check (language in ('de', 'en')),
  voice_id text not null,
  unique (id, user_id),
  unique (series_id, language),
  foreign key (series_id, user_id) references public.series (id, user_id) on delete cascade
);
-- Zielkonten eines Kanals, höchstens eines je Plattform
create table public.series_accounts (
  channel_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('instagram', 'tiktok', 'youtube')),
  social_account_id uuid not null,
  primary key (channel_id, platform),
  foreign key (channel_id, user_id) references public.series_channels (id, user_id) on delete cascade,
  foreign key (social_account_id, user_id) references public.social_accounts (id, user_id) on delete cascade
);
create table public.series_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  series_id uuid not null,
  title text not null check (char_length(title) between 1 and 200),
  -- [{claim, value, country, year, source, url, checkedOn}]
  facts jsonb not null default '[]'::jsonb check (jsonb_typeof(facts) = 'array'),
  status text not null default 'proposed' check (status in ('proposed', 'verified', 'used', 'rejected')),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (series_id, user_id) references public.series (id, user_id) on delete cascade
);
create table public.episodes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  series_id uuid not null,
  topic_id uuid,
  number integer not null check (number > 0),
  title text not null check (char_length(title) between 1 and 200),
  -- Inhalt und Regie für die Engine, dort streng geprüft
  script jsonb not null check (jsonb_typeof(script -> 'fassungen') = 'object'),
  direction jsonb not null check (jsonb_typeof(direction) = 'object'),
  status text not null default 'producing'
    check (status in ('producing', 'review', 'approved', 'scheduled', 'posted', 'skipped', 'discarded', 'failed')),
  scheduled_at timestamptz,
  approved_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (series_id, number),
  foreign key (series_id, user_id) references public.series (id, user_id) on delete cascade,
  foreign key (topic_id, user_id) references public.series_topics (id, user_id) on delete set null (topic_id)
);
create index episodes_series_idx on public.episodes (series_id, scheduled_at);
create table public.episode_variants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  episode_id uuid not null,
  language text not null check (language in ('de', 'en')),
  status text not null default 'queued' check (status in ('queued', 'voicing', 'rendering', 'ready', 'failed')),
  -- „Neu erzeugen“ erhöht die Aufnahme; die Obergrenze hält Kosten im Rahmen
  take smallint not null default 1 check (take between 1 and 5),
  attempts smallint not null default 0,
  audio_path text,
  project_id uuid,
  render_job_id uuid references public.render_jobs (id) on delete set null,
  report jsonb,
  error text,
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (episode_id, language),
  foreign key (episode_id, user_id) references public.episodes (id, user_id) on delete cascade,
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete set null (project_id)
);
create index episode_variants_open_idx on public.episode_variants (status) where status in ('queued', 'voicing', 'rendering');

alter table public.posts add column episode_variant_id uuid references public.episode_variants (id) on delete set null;
-- Jede Fassung geht höchstens einmal auf jedes Konto
create unique index posts_once_per_episode on public.posts (episode_variant_id, platform) where episode_variant_id is not null;

create trigger set_updated_at before update on public.series for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.episodes for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.episode_variants for each row execute function public.set_updated_at();

-- Clients lesen nur; geändert wird über die Funktionen unten
do $$
declare t text;
begin
  foreach t in array array['series', 'series_channels', 'series_accounts', 'series_topics', 'episodes', 'episode_variants'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_select_own', t);
  end loop;
end $$;

-- Nächster freier Termin der Serie nach einem Zeitpunkt (Ortszeit, auch über die Zeitumstellung)
create function public.next_series_slot(p_series uuid, p_after timestamptz)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select slot.at
  from public.series s
  cross join generate_series(0, 370) as d
  cross join lateral (
    select ((p_after at time zone s.timezone)::date + d) as day
  ) c
  cross join lateral (select (c.day + s.post_time) at time zone s.timezone as at) slot
  where s.id = p_series and extract(isodow from c.day)::smallint = any (s.weekdays) and slot.at > p_after
    and not exists (
      select 1 from public.episodes e
      where e.series_id = s.id and e.status not in ('skipped', 'discarded')
        and (e.scheduled_at at time zone s.timezone)::date = c.day
    )
  order by slot.at limit 1;
$$;

-- Legt eine Folge an und reiht jede Sprache ein. Mindestens drei Tage Vorlauf.
create function public.create_episode(p_series uuid, p_topic uuid, p_title text, p_script jsonb, p_direction jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.series;
  episode uuid;
begin
  update public.series set next_number = next_number + 1 where id = p_series returning * into s;
  if s.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  insert into public.episodes (user_id, series_id, topic_id, number, title, script, direction, scheduled_at)
    values (s.user_id, s.id, p_topic, s.next_number - 1, p_title, p_script, p_direction,
      public.next_series_slot(s.id, now() + interval '3 days'))
    returning id into episode;
  insert into public.episode_variants (user_id, episode_id, language)
    select s.user_id, episode, c.language from public.series_channels c
    where c.series_id = s.id and p_script -> 'fassungen' ? c.language;
  if not found then
    raise exception 'no_language' using errcode = '22023';
  end if;
  update public.series_topics set status = 'used' where id = p_topic and user_id = s.user_id;
  return episode;
end;
$$;

-- Fassungen zum Vertonen übernehmen, höchstens drei Versuche
create function public.claim_series_voice(p_limit integer)
returns table (variant_id uuid, owner_id uuid, language text, take smallint, script jsonb, voices jsonb)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  update public.episode_variants v set status = 'failed', error = coalesce(v.error, 'Die Vertonung hat dreimal nicht geklappt.')
    where v.attempts >= 3 and (v.status = 'queued' or (v.status = 'voicing' and v.updated_at < now() - interval '10 minutes'));
  return query
    with picked as (
      select v.id from public.episode_variants v
      join public.episodes e on e.id = v.episode_id and e.status = 'producing'
      join public.series s on s.id = e.series_id and s.active
      where v.attempts < 3 and (
        (v.status = 'queued' and (v.attempts = 0 or v.updated_at < now() - v.attempts * interval '5 minutes'))
        or (v.status = 'voicing' and v.updated_at < now() - interval '10 minutes'))
      order by e.scheduled_at limit p_limit for update of v skip locked
    ),
    taken as (
      update public.episode_variants v set status = 'voicing', attempts = v.attempts + 1, error = null
      from picked where v.id = picked.id returning v.*
    )
    select t.id, t.user_id, t.language, t.take, e.script -> 'fassungen' -> t.language,
      (select x from jsonb_array_elements(f.voices) x where x ->> 'id' = c.voice_id)
    from taken t
    join public.episodes e on e.id = t.episode_id
    join public.series s on s.id = e.series_id
    join public.format_templates f on f.id = s.template_id
    join public.series_channels c on c.series_id = s.id and c.language = t.language;
end;
$$;

-- Ton ist da: Projekt anlegen (oder wiederverwenden) und Rendern beauftragen
create function public.save_series_voice(p_variant uuid, p_audio text, p_heard jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.episode_variants;
  e public.episodes;
  project uuid;
  job uuid;
begin
  select * into v from public.episode_variants where id = p_variant and status = 'voicing' for update;
  if v.id is null then
    return null;
  end if;
  select * into e from public.episodes where id = v.episode_id;
  project := v.project_id;
  if project is null then
    insert into public.projects (user_id, brand_id, title, caption, status)
      select v.user_id, s.brand_id, left(e.title || ' (' || upper(v.language) || ')', 200),
        left(coalesce(e.script -> 'fassungen' -> v.language ->> 'caption', ''), 2200), 'rendering'
      from public.series s where s.id = e.series_id
      returning id into project;
  end if;
  insert into public.render_jobs (user_id, project_id, engine, input)
    values (v.user_id, project, 'server', jsonb_build_object(
      'language', v.language, 'audioPath', p_audio, 'folge', e.script, 'regie', e.direction, 'gehoert', p_heard))
    returning id into job;
  update public.episode_variants
    set status = 'rendering', audio_path = p_audio, project_id = project, render_job_id = job, error = null
    where id = v.id;
  return job;
end;
$$;

create function public.fail_series_voice(p_variant uuid, p_error text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.episode_variants set status = 'queued', error = left(p_error, 500) where id = p_variant and status = 'voicing';
$$;

/*
 * Bringt alle Folgen einen Schritt weiter. Beliebig oft aufrufbar: Jeder Übergang prüft den alten Zustand,
 * und die Sperre lässt nie zwei Läufe gleichzeitig zu.
 */
create function public.advance_series()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e record;
begin
  perform pg_advisory_xact_lock(hashtext('clippilot_series'));

  -- Ergebnis des Renderns. Fertig heißt: Die Engine hat Länge, Ton, Bon und Größe geprüft.
  update public.episode_variants v set status = 'ready', report = j.report, error = null
    from public.render_jobs j
    where j.id = v.render_job_id and v.status = 'rendering' and j.status = 'done' and j.report is not null;
  update public.episode_variants v set status = 'failed', error = coalesce(j.error, 'Rendern fehlgeschlagen')
    from public.render_jobs j
    where j.id = v.render_job_id and v.status = 'rendering' and j.status in ('failed', 'cancelled');

  update public.episodes x set status = 'failed',
      error = (select v.error from public.episode_variants v where v.episode_id = x.id and v.status = 'failed' limit 1)
    where x.status = 'producing'
      and exists (select 1 from public.episode_variants v where v.episode_id = x.id and v.status = 'failed');
  update public.episodes x set status = case s.mode when 'auto' then 'approved' else 'review' end,
      approved_at = case s.mode when 'auto' then now() end
    from public.series s
    where s.id = x.series_id and x.status = 'producing'
      and not exists (select 1 from public.episode_variants v where v.episode_id = x.id and v.status <> 'ready');

  -- Termin verpasst: Ohne Freigabe fällt er aus, Freigegebenes rückt auf den nächsten freien Termin
  update public.episodes x set status = 'skipped'
    where x.status in ('producing', 'review', 'failed') and x.scheduled_at <= now();
  for e in
    select x.id, x.series_id from public.episodes x join public.series s on s.id = x.series_id and s.active
    where x.status = 'approved' and x.scheduled_at <= now() + interval '5 minutes' order by x.number
  loop
    update public.episodes set scheduled_at = public.next_series_slot(e.series_id, now() + interval '5 minutes') where id = e.id;
  end loop;

  -- Freigegeben und geprüft: Beiträge auf den festgelegten Konten planen
  insert into public.posts
    (user_id, brand_id, project_id, platform, social_account_id, episode_variant_id, status, method, source, caption, scheduled_at, ai_generated)
    select x.user_id, s.brand_id, v.project_id, a.platform, a.social_account_id, v.id, 'planned', 'api', 'agent', p.caption, x.scheduled_at, true
    from public.episodes x
    join public.series s on s.id = x.series_id and s.active
    join public.episode_variants v on v.episode_id = x.id and v.status = 'ready'
    join public.projects p on p.id = v.project_id and p.output_path is not null
    join public.series_channels c on c.series_id = s.id and c.language = v.language
    join public.series_accounts a on a.channel_id = c.id
    join public.social_accounts sa on sa.id = a.social_account_id and sa.status = 'connected'
    where x.status = 'approved'
    on conflict do nothing;
  update public.episodes x set status = 'scheduled'
    where x.status = 'approved' and exists (
      select 1 from public.posts p join public.episode_variants v on v.id = p.episode_variant_id where v.episode_id = x.id);

  -- Im Planer von Hand gelöscht
  update public.episodes x set status = 'skipped'
    where x.status = 'scheduled' and not exists (
      select 1 from public.posts p join public.episode_variants v on v.id = p.episode_variant_id where v.episode_id = x.id);
  -- Alles erledigt
  update public.episodes x set status = case when r.good then 'posted' else 'failed' end,
      error = case when r.good then null else 'Das Posten hat nicht geklappt' end
    from (
      select v.episode_id, bool_or(p.status in ('published', 'draft')) as good
      from public.posts p join public.episode_variants v on v.id = p.episode_variant_id
      group by v.episode_id having bool_and(p.status in ('published', 'draft', 'failed'))
    ) r
    where r.episode_id = x.id and x.status = 'scheduled';
end;
$$;

-- ---------------------------------------------------------------------------
-- Aktionen aus der App
-- ---------------------------------------------------------------------------

-- Einrichten und ändern in einem Schritt. p_channels: [{language, voice, accounts: [uuid]}]
create function public.save_series(p_brand uuid, p_template text, p_weekdays smallint[], p_time time, p_mode text, p_channels jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  tpl public.format_templates;
  sid uuid;
  ch jsonb;
  cid uuid;
begin
  select * into tpl from public.format_templates f
    where f.id = p_template and (not f.admin_only or exists (select 1 from public.app_admins a where a.user_id = uid));
  if tpl.id is null or not exists (select 1 from public.brands b where b.id = p_brand and b.user_id = uid) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if jsonb_typeof(p_channels) is distinct from 'array' or jsonb_array_length(p_channels) = 0 then
    raise exception 'no_channel' using errcode = '22023';
  end if;
  insert into public.series as s (user_id, brand_id, template_id, weekdays, post_time, mode)
    values (uid, p_brand, p_template, p_weekdays, p_time, p_mode)
    on conflict (brand_id, template_id) do update
      set weekdays = excluded.weekdays, post_time = excluded.post_time, mode = excluded.mode
    returning s.id into sid;
  delete from public.series_channels c where c.series_id = sid
    and c.language not in (select x ->> 'language' from jsonb_array_elements(p_channels) x);
  for ch in select * from jsonb_array_elements(p_channels) loop
    if not ch ->> 'language' = any (tpl.languages)
      or not exists (select 1 from jsonb_array_elements(tpl.voices) v where v ->> 'id' = ch ->> 'voice') then
      raise exception 'invalid_channel' using errcode = '22023';
    end if;
    insert into public.series_channels as c (user_id, series_id, language, voice_id)
      values (uid, sid, ch ->> 'language', ch ->> 'voice')
      on conflict (series_id, language) do update set voice_id = excluded.voice_id
      returning c.id into cid;
    delete from public.series_accounts a where a.channel_id = cid;
    insert into public.series_accounts (channel_id, user_id, platform, social_account_id)
      select cid, uid, a.platform, a.id from public.social_accounts a
      where a.user_id = uid and a.id::text in (select jsonb_array_elements_text(coalesce(ch -> 'accounts', '[]')));
  end loop;
  return sid;
end;
$$;

-- „Vollautomatisch“ erst nach fünf freigegebenen Folgen
create function public.guard_series_mode()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- „on conflict do update“ meldet sich zuerst als Insert; geprüft wird dann beim Update
  if tg_op = 'INSERT' and exists (
    select 1 from public.series s where s.brand_id = new.brand_id and s.template_id = new.template_id) then
    return new;
  end if;
  if new.mode = 'auto' and (tg_op = 'INSERT' or old.mode <> 'auto')
    and (select count(*) from public.episodes e where e.series_id = new.id and e.approved_at is not null) < 5 then
    raise exception 'auto_needs_five' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger series_guard_mode before insert or update of mode on public.series
  for each row execute function public.guard_series_mode();

-- Pause hält auch schon geplante Beiträge an; beim Weiterlaufen werden sie neu geplant
create function public.set_series_active(p_series uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.series set active = p_active where id = p_series and user_id = auth.uid();
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not p_active then
    delete from public.posts p using public.episode_variants v, public.episodes e
      where p.episode_variant_id = v.id and v.episode_id = e.id and e.series_id = p_series and p.status = 'planned';
    update public.episodes e set status = 'approved' where e.series_id = p_series and e.status = 'scheduled'
      and not exists (select 1 from public.posts p join public.episode_variants v on v.id = p.episode_variant_id where v.episode_id = e.id);
  end if;
  perform public.advance_series();
end;
$$;

-- Freigeben, verwerfen oder neu erzeugen. Was schon online ist, lässt sich nicht mehr ändern.
create function public.decide_episode(p_episode uuid, p_action text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.episodes;
begin
  -- Gleiche Sperre wie advance_series, damit nichts dazwischenkommt
  perform pg_advisory_xact_lock(hashtext('clippilot_series'));
  select * into e from public.episodes where id = p_episode and user_id = auth.uid() for update;
  if e.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_action = 'approve' then
    if e.status not in ('review', 'skipped', 'failed')
      or exists (select 1 from public.episode_variants v where v.episode_id = e.id and v.status <> 'ready') then
      raise exception 'not_ready' using errcode = '22023';
    end if;
    -- Nach einem gescheiterten Beitrag noch einmal planen
    delete from public.posts p using public.episode_variants v
      where p.episode_variant_id = v.id and v.episode_id = e.id and p.status = 'failed';
    update public.episodes set status = 'approved', approved_at = now(), error = null,
        scheduled_at = case when e.status = 'skipped' or scheduled_at <= now() + interval '5 minutes'
          then public.next_series_slot(e.series_id, now() + interval '5 minutes') else scheduled_at end
      where id = e.id;
  elsif p_action in ('discard', 'regenerate') then
    if e.status in ('posted', 'discarded') or exists (
      select 1 from public.posts p join public.episode_variants v on v.id = p.episode_variant_id
      where v.episode_id = e.id and p.status not in ('planned', 'failed')) then
      raise exception 'too_late' using errcode = '22023';
    end if;
    if p_action = 'regenerate' and exists (
      select 1 from public.episode_variants v where v.episode_id = e.id and (v.take >= 5 or v.status in ('voicing', 'rendering'))) then
      raise exception 'not_ready' using errcode = '22023';
    end if;
    delete from public.posts p using public.episode_variants v where p.episode_variant_id = v.id and v.episode_id = e.id;
    if p_action = 'discard' then
      update public.episodes set status = 'discarded', approved_at = null where id = e.id;
    else
      update public.episode_variants set status = 'queued', take = take + 1, attempts = 0, error = null, report = null
        where episode_id = e.id;
      update public.episodes set status = 'producing', approved_at = null, error = null,
          scheduled_at = case when e.status = 'skipped' or scheduled_at <= now() + interval '1 day'
            then public.next_series_slot(e.series_id, now() + interval '1 day') else scheduled_at end
        where id = e.id;
    end if;
  else
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  perform public.advance_series();
  return (select status from public.episodes where id = e.id);
end;
$$;

-- Videos und Tonspuren, deren letzter Beitrag seit 14 Tagen online ist. Skript, Quellen und Prüfbericht bleiben.
create function public.expired_series_files()
returns table (variant_id uuid, video_path text, audio_path text)
language sql
stable
security definer
set search_path = ''
as $$
  select v.id, d.output_path, v.audio_path
  from public.episode_variants v
  join public.episodes e on e.id = v.episode_id and e.status = 'posted'
  left join public.projects d on d.id = v.project_id
  where v.audio_path is not null
    and (select max(coalesce(p.published_at, p.updated_at)) from public.posts p where p.episode_variant_id = v.id) < now() - interval '14 days'
  limit 20;
$$;
create function public.clear_series_files(p_variant uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.projects d set output_path = null from public.episode_variants v where v.id = p_variant and d.id = v.project_id;
  update public.episode_variants set audio_path = null where id = p_variant;
$$;

-- Erinnerungen der Serien: Folge wartet auf Freigabe, oder ein Termin ist ausgefallen
create function public.due_series_notifications(p_now timestamptz default now())
returns table (user_id uuid, kind text, ref text, data jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select e.user_id, 'series', e.id || ':review:' || (select max(v.take) from public.episode_variants v where v.episode_id = e.id),
    jsonb_build_object('status', 'review', 'title', e.title, 'episode', e.id)
  from public.episodes e
  where e.status = 'review' and e.updated_at > p_now - interval '12 hours'
  union all
  select s.user_id, 'series', s.id || ':missed:' || slot.day, jsonb_build_object('status', 'missed', 'title', b.name)
  from public.series s
  join public.brands b on b.id = s.brand_id
  cross join lateral (select (p_now at time zone s.timezone)::date as day) slot
  where s.active and extract(isodow from slot.day)::smallint = any (s.weekdays)
    and (slot.day + s.post_time) at time zone s.timezone between p_now - interval '2 hours' and p_now
    -- Eine neue Serie braucht drei Tage Vorlauf
    and s.created_at < p_now - interval '4 days'
    and not exists (
      select 1 from public.posts p
      join public.episode_variants v on v.id = p.episode_variant_id
      join public.episodes e on e.id = v.episode_id
      where e.series_id = s.id and (p.scheduled_at at time zone s.timezone)::date = slot.day
    );
$$;

-- Alle fünf Minuten: Zustände fortschreiben, und die Function nur rufen, wenn etwas zu vertonen oder aufzuräumen ist
create function public.invoke_series()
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
  ) and not exists (select 1 from public.expired_series_files()) then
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
    'next_series_slot(uuid, timestamptz)', 'create_episode(uuid, uuid, text, jsonb, jsonb)', 'claim_series_voice(integer)',
    'save_series_voice(uuid, text, jsonb)', 'fail_series_voice(uuid, text)', 'advance_series()', 'invoke_series()', 'guard_series_mode()',
    'expired_series_files()', 'clear_series_files(uuid)', 'due_series_notifications(timestamptz)'
  ] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
  foreach f in array array['save_series(uuid, text, smallint[], time, text, jsonb)', 'set_series_active(uuid, boolean)', 'decide_episode(uuid, text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
select cron.schedule('clippilot-series', '*/5 * * * *', 'select public.invoke_series()');
