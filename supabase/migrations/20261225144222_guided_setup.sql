-- Geführtes Setup (D-054): zusätzliche Angaben an der Marke + Tageslimit für den KI-Setup-Assistenten
alter table public.brands
  add column goal text check (goal in ('followers', 'customers', 'sales', 'authority')),
  add column content_pillars text[] not null default '{}' check (cardinality(content_pillars) <= 30),
  add column camera_style text check (camera_style in ('face', 'faceless', 'both')),
  add column audience_groups text[] not null default '{}' check (cardinality(audience_groups) <= 30),
  add column audience_region text check (audience_region in ('dach', 'international', 'both')),
  add column extra_notes text not null default '' check (char_length(extra_notes) <= 4000);
grant update (goal, content_pillars, camera_style, audience_groups, audience_region, extra_notes)
  on public.brands to authenticated;

-- Zählt KI-Aufrufe pro Nutzer und Tag; nur service_role (Edge Functions) hat Zugriff
create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default (now() at time zone 'Europe/Berlin')::date,
  kind text not null check (char_length(kind) between 1 and 40),
  count integer not null default 0,
  primary key (user_id, day, kind)
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;
grant select, insert, update, delete on public.ai_usage to service_role;

create or replace function public.consume_ai_quota(uid uuid, usage_kind text, max_per_day integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  used integer;
begin
  insert into public.ai_usage as u (user_id, kind, count) values (uid, usage_kind, 1)
  on conflict (user_id, day, kind) do update set count = u.count + 1
  returning u.count into used;
  return used <= max_per_day;
end;
$$;
revoke all on function public.consume_ai_quota(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(uuid, text, integer) to service_role;
