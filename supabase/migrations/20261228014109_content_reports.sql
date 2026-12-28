-- Gemeldete KI-Inhalte (D-085): Google Play verlangt, dass sich erzeugte Inhalte in der App melden lassen.
-- Jede Person meldet ein Stück höchstens einmal; bearbeitet wird von Hand (handled_at, nur service_role).
create table public.content_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('idea', 'episode')),
  ref uuid not null,
  reason text not null check (reason in ('offensive', 'wrong', 'rights', 'other')),
  note text not null default '' check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  unique (user_id, kind, ref)
);
create index content_reports_open_idx on public.content_reports (created_at) where handled_at is null;

alter table public.content_reports enable row level security;
revoke all on public.content_reports from anon, authenticated;
grant select on public.content_reports to authenticated;
grant insert (kind, ref, reason, note) on public.content_reports to authenticated;
grant all on public.content_reports to service_role;
create policy "content_reports_select_own" on public.content_reports
  for select to authenticated using (user_id = (select auth.uid()));
create policy "content_reports_insert_own" on public.content_reports
  for insert to authenticated with check (user_id = (select auth.uid()));
