-- Vormerkungen für die Abos (D-079). Bezahlt wird hier nichts.
create table public.plan_waitlist (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null check (plan in ('creator', 'autopilot')),
  billing text not null check (billing in ('monthly', 'yearly')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger set_updated_at before update on public.plan_waitlist
  for each row execute function public.set_updated_at();
alter table public.plan_waitlist enable row level security;
revoke all on public.plan_waitlist from anon, authenticated;
grant select, delete on public.plan_waitlist to authenticated;
grant insert (user_id, plan, billing), update (user_id, plan, billing) on public.plan_waitlist to authenticated;
grant all on public.plan_waitlist to service_role;
create policy "plan_waitlist_own" on public.plan_waitlist
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
