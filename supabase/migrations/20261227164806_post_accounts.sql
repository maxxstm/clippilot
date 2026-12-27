-- Jeder Beitrag kennt genau ein Zielkonto, jedes Konto die Sprache, in der es postet (D-072).
alter table public.social_accounts add constraint social_accounts_id_user_key unique (id, user_id);
alter table public.social_accounts add column language text check (language in ('de', 'en'));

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

-- Festlegen, in welcher Sprache ein Konto postet. Schon geplante Beiträge behalten ihr Konto.
create function public.set_account_language(p_account uuid, p_language text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.social_accounts set language = p_language where id = p_account and user_id = auth.uid();
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.set_account_language(uuid, text) from public, anon;
grant execute on function public.set_account_language(uuid, text) to authenticated;
