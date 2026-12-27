-- Erinnerungen der Serien in die vorhandene Zustellung einhängen (D-082).
-- Setzt 20261227160000_studio_push_trends voraus.
alter table public.notification_log drop constraint notification_log_kind_check;
alter table public.notification_log add constraint notification_log_kind_check
  check (kind in ('ideas', 'plan', 'post', 'evening', 'test', 'series'));

alter function public.due_notifications(timestamptz) rename to due_reminders;
create function public.due_notifications(p_now timestamptz default now())
returns table (user_id uuid, kind text, ref text, language text, data jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select r.user_id, r.kind, r.ref, r.language, r.data from public.due_reminders(p_now) r
  union all
  select d.user_id, d.kind, d.ref, s.language, d.data
  from public.due_series_notifications(p_now) d
  join public.notification_settings s on s.user_id = d.user_id and s.posts
  where exists (select 1 from public.push_subscriptions x where x.user_id = d.user_id)
    and not exists (
      select 1 from public.notification_log l where l.user_id = d.user_id and l.kind = d.kind and l.ref = d.ref);
$$;
revoke all on function public.due_notifications(timestamptz) from public, anon, authenticated;
grant execute on function public.due_notifications(timestamptz) to service_role;
