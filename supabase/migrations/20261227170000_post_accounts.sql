-- Jeder Beitrag kennt genau ein Zielkonto, jede Nische höchstens ein Konto pro Plattform (D-072).
alter table public.social_accounts add constraint social_accounts_id_user_key unique (id, user_id);
create unique index social_accounts_one_per_brand on public.social_accounts (brand_id, platform)
  where brand_id is not null;

alter table public.posts
  add column social_account_id uuid,
  -- Selbstauskunft „mit KI erstellt“, wird beim Posten an Instagram und YouTube weitergegeben
  add column ai_generated boolean not null default false,
  add constraint posts_social_account_fk foreign key (social_account_id, user_id)
    references public.social_accounts (id, user_id) on delete set null (social_account_id);
create index posts_social_account_idx on public.posts (social_account_id) where social_account_id is not null;

-- Offene Beiträge von früher: nur übernehmen, wenn es gar keine Wahl gibt
update public.posts p set social_account_id = a.id
  from public.social_accounts a
  where p.method = 'api' and p.status in ('planned', 'scheduled', 'draft')
    and a.user_id = p.user_id and a.platform = p.platform and a.status = 'connected'
    and (select count(*) from public.social_accounts o where o.user_id = p.user_id and o.platform = p.platform) = 1;

-- Konto einer Nische zuordnen (p_brand null = Zuordnung lösen). Ein anderes Konto derselben Plattform verliert sie.
-- Schon geplante Beiträge behalten ihr Konto.
create function public.assign_social_account(p_account uuid, p_brand uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_platform text;
begin
  select platform into target_platform from public.social_accounts
    where id = p_account and user_id = auth.uid();
  if target_platform is null
     or (p_brand is not null
         and not exists (select 1 from public.brands where id = p_brand and user_id = auth.uid())) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  update public.social_accounts set brand_id = null
    where user_id = auth.uid() and platform = target_platform and brand_id = p_brand and id <> p_account;
  update public.social_accounts set brand_id = p_brand where id = p_account and user_id = auth.uid();
end;
$$;
revoke all on function public.assign_social_account(uuid, uuid) from public, anon;
grant execute on function public.assign_social_account(uuid, uuid) to authenticated;
