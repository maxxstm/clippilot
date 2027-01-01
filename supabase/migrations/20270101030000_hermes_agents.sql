-- Agent-Schnittstelle (D-111 bis D-114): eigene Agents laden Videos hoch, posten und verfolgen.
-- Rein ergänzend: bestehende Schlüssel und Beiträge bleiben unverändert.

-- Je Schlüssel: erst nach Freigabe in der App (Vorgabe) oder direkt posten
alter table public.api_keys
  add column post_mode text not null default 'review' check (post_mode in ('review', 'direct'));
grant select (post_mode), update (post_mode) on public.api_keys to authenticated;

-- Legt einen Agent-Schlüssel an und gibt den Klartext genau einmal zurück. Gespeichert wird nur der Hash.
create function public.create_agent_key(p_name text, p_post_mode text default 'review')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  secret text;
begin
  if uid is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if (select count(*) from public.api_keys where user_id = uid and revoked_at is null) >= 10 then
    raise exception 'too_many_keys' using errcode = '54000';
  end if;
  secret := 'cp_' || encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.api_keys (user_id, name, key_prefix, key_hash, scopes, post_mode)
  values (
    uid, btrim(p_name), left(secret, 10), encode(extensions.digest(secret, 'sha256'), 'hex'),
    array['footage:read', 'projects:write', 'posts:write', 'posts:read', 'ideas:read'], p_post_mode
  );
  return secret;
end;
$$;
revoke all on function public.create_agent_key(text, text) from public, anon;
grant execute on function public.create_agent_key(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- agent_submissions: jeder Post-Auftrag eines Agents, samt Freigabe
-- ---------------------------------------------------------------------------
create table public.agent_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  api_key_id uuid,
  project_id uuid not null,
  platform text not null check (platform in ('instagram', 'tiktok', 'youtube')),
  account_id uuid,
  caption text not null default '' check (char_length(caption) <= 2200),
  publish_at timestamptz,
  ai_generated boolean not null default false,
  -- Namen der verwendeten Rohdateien, damit nichts doppelt verarbeitet wird
  footage text[] not null default '{}' check (cardinality(footage) <= 100),
  status text not null default 'pending'
    check (status in ('pending', 'publishing', 'approved', 'rejected', 'cancelled', 'failed')),
  post_id uuid,
  error text check (char_length(error) <= 500),
  idempotency_key text check (char_length(idempotency_key) between 1 and 200),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (api_key_id, user_id) references public.api_keys (id, user_id) on delete set null (api_key_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade,
  foreign key (post_id, user_id) references public.posts (id, user_id) on delete set null (post_id)
);
create index agent_submissions_user_idx on public.agent_submissions (user_id, created_at desc);
-- Dasselbe Video geht je Plattform nur einmal raus
create unique index agent_submissions_once on public.agent_submissions (project_id, platform)
  where status in ('pending', 'publishing', 'approved');
create unique index agent_submissions_idempotency on public.agent_submissions (user_id, api_key_id, idempotency_key)
  where idempotency_key is not null;

-- Lesen darf der Nutzer, schreiben nur die Function (service_role)
alter table public.agent_submissions enable row level security;
revoke all on public.agent_submissions from anon, authenticated;
grant select on public.agent_submissions to authenticated;
grant all on public.agent_submissions to service_role;
create policy "agent_submissions_select_own" on public.agent_submissions
  for select to authenticated using (user_id = (select auth.uid()));
