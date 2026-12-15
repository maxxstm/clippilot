-- RLS-Tests (pgTAP). Ausführen: npm run db:test
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- Zwei Testnutzer anlegen (Trigger erzeugt Profile)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');

select is((select count(*)::int from public.profiles where user_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')), 2, 'Trigger legt Profile bei Registrierung an');

-- Testdaten als Superuser
insert into public.viral_references (niche, url, platform) values ('fitness', 'https://www.instagram.com/reel/x', 'instagram');
insert into public.daily_ideas (id, user_id, idea_date, position, title)
  values ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', current_date, 1, 'Idee B');
insert into public.api_keys (id, user_id, name, key_prefix, key_hash, scopes)
  values ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Hermes', 'cp_live', repeat('a', 64), '{posts:read}');

-- Als anon: nichts sichtbar
set local role anon;
select throws_ok('select * from public.profiles', '42501', null, 'anon hat keinen Zugriff auf profiles');

-- Als Nutzer A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select is((select count(*)::int from public.profiles), 1, 'A sieht nur das eigene Profil');
select is((select count(*)::int from public.daily_ideas), 0, 'A sieht keine Ideen von B');
select ok((select count(*)::int from public.viral_references where user_id is null) >= 1, 'globale kuratierte Referenzen sind lesbar');

update public.profiles set niche = 'gehackt' where user_id = '00000000-0000-0000-0000-00000000000b';
select is((select niche from public.profiles where user_id = '00000000-0000-0000-0000-00000000000b'), null, 'A kann Profil von B nicht ändern');

select lives_ok(
  $$update public.profiles set niche = 'Fitness' where user_id = '00000000-0000-0000-0000-00000000000a'$$,
  'A kann eigenes Profil ändern');

select throws_ok(
  $$insert into public.daily_ideas (user_id, idea_date, position, title) values ('00000000-0000-0000-0000-00000000000b', current_date, 2, 'x')$$,
  '42501', null, 'A kann keine Ideen für B anlegen');

select lives_ok(
  $$insert into public.daily_ideas (id, user_id, idea_date, position, title) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', current_date, 1, 'Idee A')$$,
  'A kann eigene Idee anlegen');

select throws_ok(
  $$insert into public.daily_ideas (user_id, idea_date, position, title) values ('00000000-0000-0000-0000-00000000000a', current_date, 4, 'x')$$,
  '23514', null, 'max. 3 Ideen pro Tag (position 1–3)');

select throws_ok(
  $$insert into public.idea_references (user_id, idea_id, url, platform) values ('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000b', 'https://youtube.com/x', 'youtube')$$,
  '23503', null, 'Referenz kann nicht an fremde Idee gehängt werden');

select throws_ok(
  $$insert into public.viral_references (niche, url, platform) values ('x', 'https://tiktok.com/x', 'tiktok')$$,
  '42501', null, 'globale Referenzen nur per service_role');

select throws_ok(
  $$insert into public.posts (user_id, platform, source, agent_id) values ('00000000-0000-0000-0000-00000000000a', 'instagram', 'agent', '20000000-0000-0000-0000-00000000000a')$$,
  '42501', null, 'Nutzer können keine Agent-Posts fälschen');

select lives_ok(
  $$insert into public.posts (user_id, platform) values ('00000000-0000-0000-0000-00000000000a', 'instagram')$$,
  'Nutzer können eigene Posts anlegen');

select throws_ok('select key_hash from public.api_keys', '42501', null, 'key_hash ist für Clients nicht lesbar');
select is((select count(*)::int from public.api_keys), 1, 'eigene API-Keys (ohne Hash) sind lesbar');

select throws_ok(
  $$insert into public.agent_runs (user_id, action) values ('00000000-0000-0000-0000-00000000000a', 'test')$$,
  '42501', null, 'Audit-Log ist für Clients nicht schreibbar');

insert into public.projects (id, user_id) values ('30000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a');
select throws_ok(
  $$insert into public.render_jobs (user_id, project_id, status) values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000a', 'done')$$,
  '42501', null, 'Render-Jobs können nur als queued eingereiht werden');

select throws_ok($$select public.verify_cron_secret('x')$$, '42501', null, 'Cron-Secret-Prüfung nur für service_role');
select throws_ok($$select public.invoke_daily_ideas()$$, '42501', null, 'Cron-Auslöser nicht für Clients');

select * from finish();
rollback;
