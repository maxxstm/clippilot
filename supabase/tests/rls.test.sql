-- RLS-Tests (pgTAP). Ausführen: npm run db:test
begin;
create extension if not exists pgtap with schema extensions;
select plan(345);

-- Zwei Testnutzer anlegen (Trigger erzeugt Profile)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');

select is((select count(*)::int from public.profiles where user_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')), 2, 'Trigger legt Profile bei Registrierung an');

-- Testdaten als Superuser
-- Zeichenlimits der Marke (D-053), als Superuser
select lives_ok(
  $$insert into public.brands (id, user_id, name, niche, audience_description, tone) values ('30000000-0000-0000-0000-0000000000ff', '00000000-0000-0000-0000-00000000000a', 'Lang', repeat('n', 500), repeat('a', 4000), repeat('t', 500))$$,
  'lange Setup-Texte passen in brands');
delete from public.brands where id = '30000000-0000-0000-0000-0000000000ff';
select throws_ok(
  $$insert into public.brands (user_id, name, niche) values ('00000000-0000-0000-0000-00000000000a', 'Zu lang', repeat('n', 501))$$,
  '23514', null, 'Nische über 500 Zeichen wird abgelehnt');
delete from public.app_admins;
insert into public.app_admins (user_id) values ('00000000-0000-0000-0000-00000000000a');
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

-- Vormerkung für ein Abo (D-079)
select lives_ok(
  $$insert into public.plan_waitlist (user_id, plan, billing) values ('00000000-0000-0000-0000-00000000000a', 'autopilot', 'yearly')
    on conflict (user_id) do update set user_id = excluded.user_id, plan = excluded.plan, billing = excluded.billing$$,
  'A merkt ein Abo vor');
select lives_ok(
  $$insert into public.plan_waitlist (user_id, plan, billing) values ('00000000-0000-0000-0000-00000000000a', 'creator', 'monthly')
    on conflict (user_id) do update set user_id = excluded.user_id, plan = excluded.plan, billing = excluded.billing$$,
  'A wechselt die Vormerkung');
select is((select plan from public.plan_waitlist), 'creator', 'A sieht die eigene Vormerkung');
select throws_ok(
  $$insert into public.plan_waitlist (user_id, plan, billing) values ('00000000-0000-0000-0000-00000000000b', 'creator', 'monthly')$$,
  '42501', null, 'A kann B nichts vormerken');
select throws_ok(
  $$update public.plan_waitlist set plan = 'studio' where user_id = '00000000-0000-0000-0000-00000000000a'$$,
  '23514', null, 'unbekannte Abos werden abgelehnt');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from public.plan_waitlist), 0, 'B sieht die Vormerkung von A nicht');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
delete from public.plan_waitlist;
select is((select count(*)::int from public.plan_waitlist), 0, 'A löscht die eigene Vormerkung');

update public.profiles set display_name = 'gehackt' where user_id = '00000000-0000-0000-0000-00000000000b';
select is((select display_name from public.profiles where user_id = '00000000-0000-0000-0000-00000000000b'), null, 'A kann Profil von B nicht ändern');

select lives_ok(
  $$update public.profiles set display_name = 'Max' where user_id = '00000000-0000-0000-0000-00000000000a'$$,
  'A kann eigenes Profil ändern');
select throws_ok(
  $$update public.profiles set plan = 'studio' where user_id = '00000000-0000-0000-0000-00000000000a'$$,
  '42501', null, 'Tarif ist nicht selbst änderbar');

select throws_ok(
  $$insert into public.daily_ideas (user_id, idea_date, position, title) values ('00000000-0000-0000-0000-00000000000b', current_date, 2, 'x')$$,
  '42501', null, 'A kann keine Ideen für B anlegen');

-- Ideen legt nur der Server an (D-100)
reset role;
select lives_ok(
  $$insert into public.daily_ideas (id, user_id, idea_date, position, title) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', current_date, 1, 'Idee A')$$,
  'der Server legt eine Idee für A an');
select throws_ok(
  $$insert into public.daily_ideas (user_id, idea_date, position, title) values ('00000000-0000-0000-0000-00000000000a', current_date, 4, 'x')$$,
  '23514', null, 'max. 3 Ideen pro Tag (position 1–3)');
select throws_ok(
  $$insert into public.idea_references (user_id, idea_id, url, platform) values ('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000b', 'https://youtube.com/x', 'youtube')$$,
  '23503', null, 'Referenz kann nicht an fremde Idee gehängt werden');
set local role authenticated;
select lives_ok($$update public.daily_ideas set status = 'accepted', hook = 'Neu' where id = '10000000-0000-0000-0000-00000000000a'$$, 'A nimmt die eigene Idee an');
select throws_ok($$delete from public.daily_ideas where id = '10000000-0000-0000-0000-00000000000a'$$, '42501', null, 'A kann Ideen nicht löschen und neu würfeln');
select throws_ok($$update public.daily_ideas set generator = 'demo' where id = '10000000-0000-0000-0000-00000000000a'$$, '42501', null, 'A kann eine echte Idee nicht als Beispiel ausgeben');
select throws_ok($$select public.plan_limit('00000000-0000-0000-0000-00000000000b', 'brands')$$, '42501', null, 'A kann den Tarif von B nicht abfragen');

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

-- Phase 3–5: Editor, Posten, Tokens, Storage
select throws_ok('select * from public.social_tokens', '42501', null, 'OAuth-Tokens sind für Clients unsichtbar');
select throws_ok(
  $$insert into public.social_accounts (user_id, platform, provider) values ('00000000-0000-0000-0000-00000000000a', 'instagram', 'instagram')$$,
  '42501', null, 'Konten verbinden nur über OAuth (service_role)');

insert into public.render_jobs (id, user_id, project_id) values ('40000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000a');
select lives_ok(
  $$update public.render_jobs set status = 'done', progress = 100 where id = '40000000-0000-0000-0000-00000000000a'$$,
  'Browser-Render-Job darf vom Nutzer abgeschlossen werden');
select is((select status from public.render_jobs where id = '40000000-0000-0000-0000-00000000000a'), 'done', 'Render-Status wurde gesetzt');

select lives_ok(
  $$update public.projects set caption = 'Hallo', output_path = '00000000-0000-0000-0000-00000000000a/x.mp4' where id = '30000000-0000-0000-0000-00000000000a'$$,
  'Projekt-Caption und Video speicherbar');

select throws_ok(
  $$insert into public.posts (user_id, platform, method, status) values ('00000000-0000-0000-0000-00000000000a', 'instagram', 'api', 'published')$$,
  '42501', null, 'API-Posts kann nur der Server anlegen');

select lives_ok(
  $$insert into storage.objects (bucket_id, name, owner_id) values ('renders', '00000000-0000-0000-0000-00000000000a/v.mp4', '00000000-0000-0000-0000-00000000000a')$$,
  'Video in eigenen Ordner hochladbar');
select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner_id) values ('renders', '00000000-0000-0000-0000-00000000000b/v.mp4', '00000000-0000-0000-0000-00000000000a')$$,
  '42501', null, 'kein Upload in fremden Ordner');

set local role anon;
select is((select count(*)::int from storage.objects where bucket_id = 'renders'), 0, 'anon sieht keine Videos');

-- Marken und Tarif-Limits (B ist Free: 1 Marke)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok(
  $$insert into public.brands (user_id, name, niche, style_notes) values ('00000000-0000-0000-0000-00000000000b', 'B3', 'Tech', 'x')$$,
  '42501', null, 'Stil-Notizen schreibt nur der Server');
select lives_ok(
  $$insert into public.brands (id, user_id, name, niche) values ('30000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'B', 'Food')$$,
  'B legt erste Marke an');
select throws_ok(
  $$insert into public.brands (user_id, name, niche) values ('00000000-0000-0000-0000-00000000000b', 'B2', 'Tech')$$,
  'P0001', 'plan_limit_brands', 'Free-Tarif erlaubt nur 1 Marke');
select lives_ok(
  $$update public.profiles set active_brand_id = '30000000-0000-0000-0000-00000000000b' where user_id = '00000000-0000-0000-0000-00000000000b'$$,
  'B setzt aktive Marke');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(*)::int from public.brands), 0, 'A sieht keine Marken von B');
select lives_ok(
  $$insert into public.brands (user_id, name, niche) select '00000000-0000-0000-0000-00000000000a', 'A' || g, 'Fitness' from generate_series(1, 2) g$$,
  'Admin A ist nicht limitiert');
select throws_ok(
  $$update public.profiles set active_brand_id = '30000000-0000-0000-0000-00000000000b' where user_id = '00000000-0000-0000-0000-00000000000a'$$,
  '23503', null, 'fremde Marke kann nicht aktiv gesetzt werden');
select throws_ok($$update public.brands set is_demo = true where name = 'A1'$$, '42501', null, 'geschützte Felder der Nische sind gesperrt');
reset role;
select lives_ok(
  $$insert into public.daily_ideas (user_id, idea_date, source, title) values ('00000000-0000-0000-0000-00000000000a', current_date, 'custom', 'Eigene Idee')$$,
  'eigene Idee ohne Position');

-- Nischen: Konten, Formate, Vorbild-Reels (B besitzt Marke 3…b)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select lives_ok(
  $$insert into public.brand_accounts (brand_id, platform, handle) values ('30000000-0000-0000-0000-00000000000b', 'snapchat', 'b.snap')$$,
  'B hinterlegt Snapchat-Konto für die eigene Nische');
select throws_ok(
  $$insert into public.brand_accounts (brand_id, platform, handle) values ('30000000-0000-0000-0000-00000000000b', 'snapchat', 'zweites')$$,
  '23505', null, 'pro Nische nur ein Konto je Plattform');
select lives_ok(
  $$insert into public.brand_formats (brand_id, name, intro, parts) values ('30000000-0000-0000-0000-00000000000b', 'Mythos-Montag', 'Stimmt das?', 5)$$,
  'B legt ein Format an');
select lives_ok(
  $$insert into public.viral_references (user_id, brand_id, niche, url, platform) values ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-00000000000b', 'Food', 'https://www.instagram.com/reel/ABC123/', 'instagram')$$,
  'B hinterlegt ein Vorbild-Reel');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(*)::int from public.brand_accounts), 0, 'A sieht keine Konten von B');
select is((select count(*)::int from public.brand_formats), 0, 'A sieht keine Formate von B');
select throws_ok(
  $$insert into public.brand_formats (user_id, brand_id, name) values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000b', 'Fremd')$$,
  '23503', null, 'Format nicht an fremde Nische hängbar');
select throws_ok(
  $$insert into public.brand_accounts (user_id, brand_id, platform, handle) values ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-00000000000b', 'tiktok', 'x')$$,
  '42501', null, 'Konto nicht im Namen von B anlegbar');
reset role;

-- Demo-Modus: nur per Funktion, eigene Nische, wird beim Ausschalten komplett entfernt
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok(
  $$insert into public.brands (user_id, name, niche, is_demo) values ('00000000-0000-0000-0000-00000000000b', 'D', 'X', true)$$,
  '42501', null, 'Demo-Nische nicht direkt anlegbar');
reset role;

-- App-Schlüssel: A ist erster Nutzer = Admin, B nicht
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok($$select public.set_app_secret('gemini_api_key', 'geheim1234')$$, '42501', null, 'Nicht-Admin kann keine App-Schlüssel setzen');
select is((select count(*)::int from public.app_secrets), 0, 'Nicht-Admin sieht keine Schlüssel-Metadaten');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$select public.set_app_secret('gemini_api_key', 'geheim1234')$$, 'Admin setzt App-Schlüssel');
select lives_ok($$select public.set_app_secret('google_client_secret', 'geheim1234')$$, 'Admin setzt Google-Schlüssel');
select lives_ok($$select public.set_app_secret('tiktok_client_key', 'geheim1234')$$, 'Admin setzt TikTok-Schlüssel');
select lives_ok($$select public.set_app_secret('instagram_config_id', '123456789')$$, 'Admin setzt Instagram-Konfiguration');
select throws_ok($$delete from public.social_accounts$$, '42501', null, 'Konten trennt nur der Server (Abmeldung beim Anbieter)');
select throws_ok($$select refresh_token from public.social_tokens$$, '42501', null, 'Refresh-Tokens sind für Clients unlesbar');
select is((select hint from public.app_secrets where name = 'gemini_api_key'), '1234', 'nur die letzten 4 Zeichen sind sichtbar');
select throws_ok($$select public.get_app_secret('gemini_api_key')$$, '42501', null, 'Klartext nur für service_role');
reset role;
select is(public.get_app_secret('gemini_api_key'), 'geheim1234', 'service_role liest den Schlüssel aus dem Vault');

-- KI-Kontingent (D-054): Clients kommen nicht heran, das Limit greift
reset role;
set local role authenticated;
select throws_ok('select * from public.ai_usage', '42501', null, 'ai_usage ist für Clients gesperrt');
select throws_ok($$select public.consume_ai_quota('00000000-0000-0000-0000-00000000000a', 'setup', 1)$$, '42501', null, 'Clients dürfen kein Kontingent verbuchen');
reset role;
select is(
  array[public.consume_ai_quota('00000000-0000-0000-0000-00000000000a', 'setup', 1),
        public.consume_ai_quota('00000000-0000-0000-0000-00000000000a', 'setup', 1)],
  array[true, false], 'zweiter Aufruf über dem Limit wird abgelehnt');

-- Trend-Suche (D-061): Kostengrenze und Zugriff
reset role;
insert into public.trend_topics (user_id, brand_id, found_on, rank, title)
  values ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-00000000000b', '2030-01-01', 1, 'Thema von B');
select is(public.claim_trend_run('30000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', '2030-01-10', 0.06, 0.10), 'claimed', 'erster Lauf des Tages wird reserviert');
select is(public.claim_trend_run('30000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', '2030-01-10', 0.06, 0.10), 'running', 'gleichzeitiger zweiter Lauf wird abgewiesen');
select is(public.claim_trend_run('30000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', '2030-01-11', 0.06, 0.10), 'budget', 'über der Monatsgrenze wird nicht gesucht');
select is(public.claim_trend_run('30000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', '2030-02-01', 0.06, 0.10), 'claimed', 'neuer Monat, neues Budget');
update public.trend_runs set status = 'done' where run_date = '2030-02-01';
select is(public.claim_trend_run('30000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', '2030-02-01', 0.06, 9), 'done', 'fertiger Lauf wird nicht wiederholt');
update public.trend_runs set status = 'failed', attempts = 2 where run_date = '2030-02-01';
select is(public.claim_trend_run('30000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', '2030-02-01', 0.06, 9), 'exhausted', 'höchstens zwei Versuche pro Tag');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(*)::int from public.trend_runs), 0, 'A sieht keine Läufe von B');
select is((select count(*)::int from public.trend_topics), 0, 'A sieht keine Themen von B');
select throws_ok($$insert into public.trend_topics (user_id, brand_id, found_on, rank, title) values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000b', '2030-01-01', 1, 'x')$$, '42501', null, 'Themen schreibt nur der Server');
select throws_ok($$select public.claim_trend_run('30000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a', '2030-03-01', 0.06, 9)$$, '42501', null, 'Clients können keine Suche buchen');
select throws_ok($$insert into public.trend_reels (user_id, brand_id, found_on, rank, url) values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000b', '2030-01-01', 1, 'https://x')$$, '42501', null, 'Trends schreibt nur der Server');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from public.trend_runs), 2, 'B sieht eigene Läufe');
select is((select count(*)::int from public.trend_topics), 1, 'B sieht eigene Themen');
select lives_ok($$update public.brands set trend_tags = array['ki', 'coding'] where id = '30000000-0000-0000-0000-00000000000b'$$, 'B setzt eigene Suchbegriffe');
reset role;

-- Gemerkte Ideen und Kalender (D-064)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select lives_ok($$insert into public.content_plan (user_id, brand_id, title, idea_id) values ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-00000000000b', 'Idee B', '10000000-0000-0000-0000-00000000000b')$$, 'B merkt sich eine Idee');
select throws_ok($$insert into public.content_plan (user_id, brand_id, title, idea_id) values ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-00000000000b', 'Idee B', '10000000-0000-0000-0000-00000000000b')$$, '23505', null, 'dieselbe Idee nur einmal');
select throws_ok($$insert into public.content_plan (user_id, brand_id, title, planned_time) values ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-00000000000b', 'Ohne Tag', '18:00')$$, '23514', null, 'Uhrzeit nur mit Tag');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(*)::int from public.content_plan), 0, 'A sieht den Kalender von B nicht');
select throws_ok($$insert into public.content_plan (user_id, brand_id, title) values ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-00000000000b', 'Fremd')$$, '42501', null, 'A plant nicht für B');
select throws_ok($$insert into public.content_plan (user_id, brand_id, title) values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000b', 'Fremde Nische')$$, '23503', null, 'A plant nicht in der Nische von B');
reset role;
delete from public.daily_ideas where id = '10000000-0000-0000-0000-00000000000b';
select is((select title from public.content_plan where brand_id = '30000000-0000-0000-0000-00000000000b' and idea_id is null), 'Idee B', 'Eintrag bleibt, wenn die Idee gelöscht wird');

-- Geplante Beiträge (D-065)
insert into public.posts (id, user_id, platform, status, method, scheduled_at) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'youtube', 'planned', 'api', now() - interval '1 minute'),
  ('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b', 'youtube', 'planned', 'api', now() + interval '1 day'),
  ('40000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000b', 'youtube', 'planned', 'api', now() - interval '1 day');
select throws_ok($$insert into public.posts (user_id, platform, status, method) values ('00000000-0000-0000-0000-00000000000b', 'youtube', 'planned', 'api')$$, '23514', null, 'geplant nur mit Zeitpunkt');
select results_eq('select id from public.claim_due_posts(5)', $$values ('40000000-0000-0000-0000-000000000001'::uuid)$$, 'nur der fällige Beitrag wird übernommen');
select is((select count(*)::int from public.claim_due_posts(5)), 0, 'kein Beitrag wird zweimal übernommen');
select is((select status from public.posts where id = '40000000-0000-0000-0000-000000000003'), 'failed', 'viel zu späte Beiträge gehen nicht mehr raus');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok($$select * from public.claim_due_posts(5)$$, '42501', null, 'Clients können keine Beiträge auslösen');
reset role;

-- Hook-Test (D-148): zwei Einstiege dürfen zugleich geplant sein, derselbe nicht doppelt
insert into public.projects (id, user_id, title) values ('70000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000b', 'Test');
select lives_ok($$insert into public.posts (user_id, project_id, platform, status, method, scheduled_at, trial, variant) values
  ('00000000-0000-0000-0000-00000000000b', '70000000-0000-0000-0000-0000000000f1', 'instagram', 'planned', 'api', now() + interval '1 day', true, 'a'),
  ('00000000-0000-0000-0000-00000000000b', '70000000-0000-0000-0000-0000000000f1', 'instagram', 'planned', 'api', now() + interval '1 day', true, 'b')$$, 'beide Einstiege lassen sich planen');
select throws_ok($$insert into public.posts (user_id, project_id, platform, status, method, scheduled_at, trial, variant) values
  ('00000000-0000-0000-0000-00000000000b', '70000000-0000-0000-0000-0000000000f1', 'instagram', 'planned', 'api', now() + interval '1 day', true, 'b')$$, '23505', null, 'derselbe Einstieg nicht doppelt');
select throws_ok($$insert into public.posts (user_id, platform, trial) values ('00000000-0000-0000-0000-00000000000b', 'youtube', true)$$, '23514', null, 'Testreels nur bei Instagram');
delete from public.posts where project_id = '70000000-0000-0000-0000-0000000000f1';
delete from public.projects where id = '70000000-0000-0000-0000-0000000000f1';

-- Vertonte Dialoge (D-074): nur eigene sichtbar, Schreiben nur der Server
insert into storage.objects (bucket_id, name) values
  ('voice-takes', '00000000-0000-0000-0000-00000000000a/t.wav'), ('voice-takes', '00000000-0000-0000-0000-00000000000b/t.wav');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select results_eq($$select name from storage.objects where bucket_id = 'voice-takes'$$,
  $$values ('00000000-0000-0000-0000-00000000000a/t.wav')$$, 'A hört nur eigene Aufnahmen');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('voice-takes', '00000000-0000-0000-0000-00000000000a/x.wav')$$, '42501', null, 'Aufnahmen schreibt nur der Server');
reset role;

-- Kontosprache (D-072): jedes Konto kennt seine Sprache, Beiträge behalten ihr Konto
insert into public.social_accounts (id, user_id, platform, provider, external_profile_id) values
  ('50000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'instagram', 'instagram_unified', 'ig-a'),
  ('50000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a', 'instagram', 'instagram_unified', 'ig-b'),
  ('50000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000000b', 'instagram', 'instagram_unified', 'ig-c');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$select public.set_account_language('50000000-0000-0000-0000-00000000000a', 'de')$$, 'A legt Deutsch fest');
select lives_ok($$select public.set_account_language('50000000-0000-0000-0000-00000000000b', 'en')$$, 'A legt Englisch fest');
select throws_ok($$select public.set_account_language('50000000-0000-0000-0000-0000000000bb', 'de')$$, 'P0002', null, 'fremdes Konto bleibt unberührt');
select throws_ok($$select public.set_account_language('50000000-0000-0000-0000-00000000000a', 'fr')$$, '23514', null, 'nur verfügbare Sprachen');
select throws_ok($$update public.social_accounts set language = 'en'$$, '42501', null, 'Sprache nur über die Funktion');
select results_eq($$select id, language from public.social_accounts order by id$$,
  $$values ('50000000-0000-0000-0000-00000000000a'::uuid, 'de'::text), ('50000000-0000-0000-0000-00000000000b', 'en')$$, 'jedes Konto behält seine Sprache');
reset role;
select throws_ok($$insert into public.posts (user_id, platform, social_account_id) values ('00000000-0000-0000-0000-00000000000a', 'instagram', '50000000-0000-0000-0000-0000000000bb')$$, '23503', null, 'Beitrag nicht über ein fremdes Konto');
insert into public.posts (id, user_id, platform, social_account_id) values ('40000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000a', 'instagram', '50000000-0000-0000-0000-00000000000a');
delete from public.social_accounts where id = '50000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.posts where id = '40000000-0000-0000-0000-0000000000d1' and social_account_id is null), 1, 'Beitrag bleibt im Verlauf, wenn das Konto getrennt wird');
set local role anon;
select throws_ok($$select public.set_account_language(null, null)$$, '42501', null, 'anon kann keine Sprache setzen');
reset role;

-- Insights (D-078)
insert into public.social_accounts (id, user_id, platform, provider, external_profile_id, status) values
  ('60000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'youtube', 'google', 'yt-a', 'connected'),
  ('60000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'tiktok', 'tiktok_login', 'tt-a', 'expired');
insert into public.social_videos (id, user_id, social_account_id, post_id, group_id, platform, external_id, published_at, views) values
  ('61000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', '60000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000d1', gen_random_uuid(), 'youtube', 'v1', now(), 10);
insert into public.social_video_days (video_id, user_id, day, views) values
  ('61000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', current_date, 10);
select throws_ok($$insert into public.social_videos (user_id, social_account_id, group_id, platform, external_id, published_at) values ('00000000-0000-0000-0000-00000000000b', '60000000-0000-0000-0000-00000000000a', gen_random_uuid(), 'youtube', 'v2', now())$$, '23503', null, 'kein Video auf einem fremden Konto');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from public.social_videos) + (select count(*)::int from public.social_video_days), 0, 'B sieht keine Zahlen von A');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(*)::int from public.social_videos) + (select count(*)::int from public.social_video_days), 2, 'A sieht die eigenen Zahlen');
select throws_ok($$update public.social_videos set views = 1000000$$, '42501', null, 'Zahlen schreibt nur der Server');
select throws_ok($$select * from public.claim_insight_accounts(null, 0, 5)$$, '42501', null, 'Clients können keinen Abgleich auslösen');
reset role;
select results_eq($$select id from public.claim_insight_accounts('00000000-0000-0000-0000-00000000000a', 10, 20) where platform = 'youtube'$$, $$values ('60000000-0000-0000-0000-00000000000a'::uuid)$$, 'verbundene Konten werden übernommen');
select is((select count(*)::int from public.claim_insight_accounts('00000000-0000-0000-0000-00000000000a', 10, 20)), 0, 'nicht gleich noch einmal, abgelaufene nie');
delete from public.posts where id = '40000000-0000-0000-0000-0000000000d1';
select is((select count(*)::int from public.social_videos where id = '61000000-0000-0000-0000-00000000000a' and post_id is null), 1, 'Zahlen bleiben, wenn der Beitrag gelöscht wird');
delete from public.social_accounts where id = '60000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.social_videos where user_id = '00000000-0000-0000-0000-00000000000a') + (select count(*)::int from public.social_video_days), 0, 'Konto getrennt: geladene Zahlen sind weg');
set local role anon;
select throws_ok('select * from public.social_videos', '42501', null, 'anon sieht keine Zahlen');
reset role;

-- Erinnerungen (D-070)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select lives_ok($$select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/1', repeat('A', 87), repeat('B', 22), 'de')$$, 'B meldet ein Gerät an');
select throws_ok($$select public.save_push_subscription('https://evil.test/x', repeat('A', 87), repeat('B', 22), 'de')$$, '23514', null, 'nur echte Push-Dienste');
select throws_ok($$insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ('00000000-0000-0000-0000-00000000000b', 'https://fcm.googleapis.com/fcm/send/2', repeat('A', 87), repeat('B', 22))$$, '42501', null, 'Geräte nur über die Funktion');
select is((select count(*)::int from public.notification_settings), 1, 'Einstellungen entstehen beim Anmelden');
select throws_ok($$select * from public.due_notifications()$$, '42501', null, 'Clients sehen keine fälligen Erinnerungen');
select throws_ok($$select * from public.claim_notifications(5)$$, '42501', null, 'Clients können keine Erinnerungen auslösen');
select throws_ok($$select * from public.ensure_push_keys(null, null)$$, '42501', null, 'Clients lesen keine Push-Schlüssel');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(*)::int from public.push_subscriptions) + (select count(*)::int from public.notification_settings), 0, 'A sieht Geräte und Einstellungen von B nicht');
reset role;

-- Fester Zeitpunkt: 15. Juli 2030, 08:10 in Berlin (Sommerzeit)
update public.profiles set active_brand_id = '30000000-0000-0000-0000-00000000000b' where user_id = '00000000-0000-0000-0000-00000000000b';
insert into public.daily_ideas (user_id, brand_id, idea_date, position, title) values
  ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-00000000000b', '2030-07-15', 1, 'Idee 1'),
  ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-00000000000b', '2030-07-15', 2, 'Idee 2');
insert into public.content_plan (user_id, brand_id, title, planned_on, planned_time) values
  ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-00000000000b', 'Drehtag', '2030-07-15', null),
  ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-00000000000b', 'Reel', '2030-07-15', '18:00');
select results_eq($$select kind, data ->> 'title' from public.due_notifications('2030-07-15 06:10+00') order by 1, 2$$,
  $$values ('ideas'::text, 'Idee 1'::text), ('plan', 'Drehtag')$$, 'morgens: Ideen und Einträge ohne Uhrzeit');
select is((select count(*)::int from public.due_notifications('2030-07-15 05:50+00')), 0, 'vor der gewählten Uhrzeit kommt nichts');
select results_eq($$select kind, data ->> 'time' from public.due_notifications('2030-07-15 15:40+00')$$,
  $$values ('plan'::text, '18:00'::text)$$, 'eine halbe Stunde vor dem Termin');
select results_eq($$select kind, data ->> 'title' from public.due_notifications('2030-07-15 17:05+00')$$,
  $$values ('evening'::text, 'Drehtag'::text)$$, 'abends, solange nichts gepostet ist');
insert into public.posts (user_id, platform, status, method, published_at) values
  ('00000000-0000-0000-0000-00000000000b', 'youtube', 'published', 'api', '2030-07-15 10:00+00');
select is((select count(*)::int from public.due_notifications('2030-07-15 17:05+00')), 0, 'nach dem Posten bleibt es abends still');
insert into public.posts (user_id, platform, status, method, scheduled_at, error) values
  ('00000000-0000-0000-0000-00000000000b', 'youtube', 'failed', 'api', now(), 'Limit');
update public.notification_settings set ideas = false, plan = false, evening = false;
select is((select count(*)::int from public.claim_notifications(100) where kind = 'post' and data ->> 'error' = 'Limit'), 1, 'fehlgeschlagener Beitrag wird gemeldet');
select is((select count(*)::int from public.claim_notifications(100)), 0, 'jede Erinnerung kommt genau einmal');
select is((select count(*)::int from public.ensure_push_keys(null, null)), (select count(*)::int from vault.secrets where name = 'clippilot_push_private'), 'ohne Schlüssel kommt nichts zurück');

-- ---------------------------------------------------------------------------
-- Render-Dienst (D-077)
-- ---------------------------------------------------------------------------
reset role;
insert into public.api_keys (user_id, name, key_prefix, key_hash, scopes)
  values ('00000000-0000-0000-0000-00000000000b', 'Laptop', 'cp_work', repeat('b', 64), '{renders:work}');
insert into public.projects (id, user_id) values
  ('30000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b'),
  ('30000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-00000000000b');
insert into public.render_jobs (id, user_id, project_id, engine, input, created_at) values
  ('40000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-0000000000b1', 'server', '{}', now() - interval '2 min'),
  ('40000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-0000000000b2', 'server', '{}', now() - interval '1 min');

select is((select allowed from public.use_api_key(repeat('b', 64), 'renders:work', 1)), true, 'Schlüssel mit passendem Scope gilt');
select is((select allowed from public.use_api_key(repeat('b', 64), 'renders:work', 1)), false, 'zu viele Aufrufe werden gebremst');
select is((select count(*)::int from public.use_api_key(repeat('a', 64), 'renders:work')), 0, 'Schlüssel ohne Scope gilt nicht');
update public.api_keys set revoked_at = now() where key_hash = repeat('b', 64);
select is((select count(*)::int from public.use_api_key(repeat('b', 64), 'renders:work')), 0, 'widerrufener Schlüssel gilt nicht');

select is((select count(*)::int from public.claim_render_job('00000000-0000-0000-0000-00000000000a', 'fremd')), 0, 'fremde Aufträge bleiben unsichtbar');
select is((select id from public.claim_render_job('00000000-0000-0000-0000-00000000000b', 'pc1')), '40000000-0000-0000-0000-0000000000b1'::uuid, 'ältester Auftrag zuerst');
select is((select status from public.projects where id = '30000000-0000-0000-0000-0000000000b1'), 'rendering', 'Projekt zeigt den Render-Status');
select is((select id from public.claim_render_job('00000000-0000-0000-0000-00000000000b', 'pc2')), '40000000-0000-0000-0000-0000000000b2'::uuid, 'zweiter Rechner bekommt den nächsten Auftrag');
create temp table alt as select lease_token from public.render_jobs where id = '40000000-0000-0000-0000-0000000000b1';
select is((select attempts::int from public.claim_render_job('00000000-0000-0000-0000-00000000000b', 'pc1')), 2, 'nach einem Neustart bekommt der Rechner seinen Auftrag sofort zurück');
select is(public.touch_render_job('00000000-0000-0000-0000-00000000000b', '40000000-0000-0000-0000-0000000000b1', (select lease_token from alt), 50), false, 'die alte Leihe gilt nicht mehr');
select is(public.finish_render_job('00000000-0000-0000-0000-00000000000b', '40000000-0000-0000-0000-0000000000b1', (select lease_token from alt), 'alt.mp4', '{}'), false, 'ein alter Prozess kann nichts fertig melden');
update public.render_jobs set lease_until = now() - interval '1 second' where id = '40000000-0000-0000-0000-0000000000b2';
select is((select worker from public.claim_render_job('00000000-0000-0000-0000-00000000000b', 'pc3')), 'pc3', 'abgelaufene Leihe geht an einen anderen Rechner');
select is(public.finish_render_job('00000000-0000-0000-0000-00000000000b', id, lease_token, 'neu.mp4', '{}'), true, 'fertig melden') from public.render_jobs where id = '40000000-0000-0000-0000-0000000000b2';
select is(public.finish_render_job('00000000-0000-0000-0000-00000000000b', id, lease_token, 'neu.mp4', '{}'), true, 'doppelte Meldung schadet nicht') from public.render_jobs where id = '40000000-0000-0000-0000-0000000000b2';
select results_eq($$select status, output_path from public.projects where id = '30000000-0000-0000-0000-0000000000b2'$$, $$values ('ready'::text, 'neu.mp4'::text)$$, 'das Video hängt am Projekt');
select is(public.fail_render_job('00000000-0000-0000-0000-00000000000b', id, lease_token, 'Absturz', true), 'queued', 'Fehler im zweiten Versuch: noch einmal') from public.render_jobs where id = '40000000-0000-0000-0000-0000000000b1';
select is((select count(*)::int from public.claim_render_job('00000000-0000-0000-0000-00000000000b', 'pc1')), 0, 'die Wiederholung wartet');
update public.render_jobs set not_before = null where id = '40000000-0000-0000-0000-0000000000b1';
select is((select attempts::int from public.claim_render_job('00000000-0000-0000-0000-00000000000b', 'pc1')), 3, 'dritter Versuch');
select is((select count(*)::int from public.claim_render_job('00000000-0000-0000-0000-00000000000b', 'pc1')), 0, 'kein vierter Versuch');
select results_eq($$select j.status, p.status from public.render_jobs j join public.projects p on p.id = j.project_id where j.id = '40000000-0000-0000-0000-0000000000b1'$$, $$values ('failed'::text, 'failed'::text)$$, 'danach ist der Auftrag gescheitert');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok($$select * from public.claim_render_job('00000000-0000-0000-0000-00000000000b', 'x')$$, '42501', null, 'Clients können keine Aufträge übernehmen');
select throws_ok($$select * from public.use_api_key(repeat('b', 64), 'renders:work')$$, '42501', null, 'Clients können keine Schlüssel prüfen');
update public.render_jobs set status = 'done' where id = '40000000-0000-0000-0000-0000000000b1';
select is((select status from public.render_jobs where id = '40000000-0000-0000-0000-0000000000b1'), 'failed', 'Clients ändern keine Server-Aufträge');
reset role;

-- ---------------------------------------------------------------------------
-- Serien und Autopilot (D-082)
-- ---------------------------------------------------------------------------
update public.projects set output_path = null where user_id = '00000000-0000-0000-0000-00000000000a';
insert into public.brands (id, user_id, name, niche) values
  ('50000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Serie', 'Geld');
insert into public.social_accounts (id, user_id, platform, provider, external_profile_id, status) values
  ('51000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'youtube', 'youtube', 'yt-serie', 'connected'),
  ('51000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'instagram', 'instagram', 'ig-serie', 'connected');
create temp table serie (id uuid);
create temp table folge (n int, id uuid);
grant all on serie, folge to authenticated;
create function pg_temp.fertig(p_episode uuid) returns void language plpgsql as $$
declare r record;
begin
  for r in select * from public.claim_series_voice(10) loop
    perform public.save_series_voice(r.variant_id, 'a.wav', '[]');
  end loop;
  update public.render_jobs j set status = 'done', report = '{"dauer": 40}', output_path = 'x.mp4'
    from public.episode_variants v where v.render_job_id = j.id and v.episode_id = p_episode;
  update public.projects d set status = 'ready', output_path = 'x.mp4'
    from public.episode_variants v where v.project_id = d.id and v.episode_id = p_episode;
  perform public.advance_series();
end $$;
create function pg_temp.neu(p_n int) returns void language sql as $$
  insert into folge select p_n, public.create_episode((select id from serie), null, 'Folge ' || p_n,
    '{"fassungen": {"de": {"caption": "Text DE", "zeilen": []}, "en": {"caption": "Text EN", "zeilen": []}}}', '{}')
$$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from public.format_templates), 0, 'Vorlagen sieht vorerst nur der Betreiber');
select throws_ok($$select public.save_series('30000000-0000-0000-0000-00000000000b', 'follow_the_money', '{1}', '18:00', 'review', '[{"language": "de", "voice": "a"}]')$$, 'P0002', null, 'andere Nutzer können die Vorlage nicht verwenden');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$select public.save_series('50000000-0000-0000-0000-00000000000a', 'follow_the_money', '{1}', '18:00', 'auto', '[{"language": "de", "voice": "a"}]')$$, '22023', 'auto_needs_five', 'Vollautomatisch geht nicht sofort');
select throws_ok($$select public.save_series('50000000-0000-0000-0000-00000000000a', 'follow_the_money', '{1}', '18:00', 'review', '[{"language": "de", "voice": "x"}]')$$, '22023', 'invalid_channel', 'unbekannte Stimme');
insert into serie select public.save_series('50000000-0000-0000-0000-00000000000a', 'follow_the_money', '{1,2,3,4,5,6,7}', '18:00', 'review',
  '[{"language": "de", "voice": "a", "accounts": ["51000000-0000-0000-0000-00000000000a", "51000000-0000-0000-0000-00000000000b"]}, {"language": "en", "voice": "a", "accounts": ["51000000-0000-0000-0000-00000000000a"]}]');
select is((select count(*)::int from public.series_accounts), 2, 'fremde Konten werden nie Ziel');
select is(public.save_series('50000000-0000-0000-0000-00000000000a', 'follow_the_money', '{1,2,3,4,5,6,7}', '18:00', 'review',
  '[{"language": "de", "voice": "a", "accounts": ["51000000-0000-0000-0000-00000000000a"]}, {"language": "en", "voice": "a", "accounts": ["51000000-0000-0000-0000-00000000000a"]}]'), (select id from serie), 'Ändern legt keine zweite Serie an');
select throws_ok($$update public.series set mode = 'auto'$$, '42501', null, 'Clients ändern Serien nur über die Funktionen');
select throws_ok($$select public.advance_series()$$, '42501', null, 'Clients können den Ablauf nicht anstoßen');
reset role;

select pg_temp.neu(1);
select ok((select scheduled_at >= now() + interval '3 days' and scheduled_at < now() + interval '5 days' from public.episodes where number = 1), 'mindestens drei Tage Vorlauf');
select is((select to_char(scheduled_at at time zone 'Europe/Berlin', 'HH24:MI') from public.episodes where number = 1), '18:00', 'Uhrzeit in deutscher Zeit');
select pg_temp.neu(2);
select ok((select max(scheduled_at) - min(scheduled_at) between interval '22 hours' and interval '26 hours' from public.episodes), 'jeder Termin wird nur einmal vergeben');
select is((select to_char(public.next_series_slot(id, '2030-10-27 00:30+00') at time zone 'UTC', 'DD HH24:MI') from serie), '27 17:00', 'Zeitumstellung verschiebt die Ortszeit nicht');
update public.series set weekdays = '{7}';
select is((select extract(isodow from public.next_series_slot(id, '2030-07-15 06:00+00') at time zone 'Europe/Berlin')::int from serie), 7, 'nur an gewählten Tagen');
update public.series set weekdays = '{1,2,3,4,5,6,7}';

create temp table ton as select * from public.claim_series_voice(1);
select results_eq($$select language, voices #>> '{roles,muenze,voice}', take::int from ton$$, $$select v.language, 'Leda'::text, 1 from public.episode_variants v join ton on ton.variant_id = v.id$$, 'Vertonung bekommt Text und Stimmen');
select is((select count(*)::int from public.claim_series_voice(10)), 3, 'jede Fassung wird nur einmal übernommen');
select isnt((select public.save_series_voice(variant_id, 'a.wav', '[]') from ton), null, 'Ton speichern startet das Rendern');
select is((select public.save_series_voice(variant_id, 'a.wav', '[]') from ton), null, 'doppelte Meldung rendert nicht noch einmal');
update public.episode_variants set status = 'queued', attempts = 0 where status = 'voicing';
select pg_temp.fertig(id) from folge where n = 1;
select results_eq($$select number, status from public.episodes order by number$$, $$values (1, 'review'::text), (2, 'producing')$$, 'fertige Folge wartet auf Freigabe');
select is((select count(*)::int from public.posts where episode_variant_id is not null), 0, 'ohne Freigabe entsteht kein Beitrag');
select is((select data ->> 'title' from public.due_series_notifications() where data ->> 'status' = 'review'), 'Folge 1', 'Erinnerung an die Freigabe');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from public.episodes) + (select count(*)::int from public.series), 0, 'B sieht die Serie von A nicht');
select throws_ok(format('select public.decide_episode(%L, ''approve'')', id), 'P0002', null, 'B kann nichts freigeben') from folge where n = 1;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok(format('select public.decide_episode(%L, ''approve'')', id), '22023', 'not_ready', 'unfertige Folge lässt sich nicht freigeben') from folge where n = 2;
select is(public.decide_episode(id, 'approve'), 'scheduled', 'Freigabe plant die Beiträge') from folge where n = 1;
select throws_ok(format('select public.decide_episode(%L, ''approve'')', id), '22023', 'not_ready', 'zweimal freigeben geht nicht') from folge where n = 1;
reset role;
select public.advance_series();
select results_eq($$select p.platform, p.status, p.source, p.ai_generated, p.caption, p.scheduled_at = e.scheduled_at from public.posts p join public.episode_variants v on v.id = p.episode_variant_id join public.episodes e on e.id = v.episode_id order by p.caption$$,
  $$values ('youtube'::text, 'planned'::text, 'agent'::text, true, 'Text DE'::text, true), ('youtube', 'planned', 'agent', true, 'Text EN', true)$$, 'ein Beitrag je Sprache, auch nach zwei Läufen');

set local role authenticated;
select public.set_series_active(id, false) from serie;
select is((select count(*)::int from public.posts where episode_variant_id is not null), 0, 'Pause nimmt geplante Beiträge zurück');
select public.set_series_active(id, true) from serie;
select is((select count(*)::int from public.posts where episode_variant_id is not null), 2, 'Weiterlaufen plant sie wieder');
reset role;
update public.posts set status = 'published', published_at = now() - interval '15 days' where episode_variant_id is not null;
select public.advance_series();
select is((select status from public.episodes where number = 1), 'posted', 'gepostet');
select is((select count(*)::int from public.expired_series_files()), 2, 'nach 14 Tagen sind die Dateien fällig');
select public.clear_series_files(variant_id) from public.expired_series_files();
select is((select count(*)::int from public.expired_series_files()), 0, 'und danach erledigt');
select ok((select script is not null from public.episodes where number = 1), 'das Skript bleibt');

select pg_temp.fertig(id) from folge where n = 2;
update public.episodes set scheduled_at = now() - interval '1 minute' where number = 2;
select public.advance_series();
select is((select status from public.episodes where number = 2), 'skipped', 'ohne Freigabe fällt der Termin aus');
select is((select count(*)::int from public.posts p join public.episode_variants v on v.id = p.episode_variant_id join folge f on f.id = v.episode_id where f.n = 2), 0, 'und es wird nichts gepostet');
update public.series set created_at = now() - interval '10 days', post_time = (now() at time zone 'Europe/Berlin' - interval '1 minute')::time;
select is((select count(*)::int from public.due_series_notifications() where data ->> 'status' = 'missed'), 1, 'der ausgefallene Termin wird gemeldet');
set local role authenticated;
select is(public.decide_episode(id, 'regenerate'), 'producing', 'neu erzeugen') from folge where n = 2;
reset role;
select is((select min(take)::int from public.claim_series_voice(10)), 2, 'neu erzeugen macht eine neue Aufnahme');
update public.episode_variants set attempts = 3, updated_at = now() where status = 'voicing';
select public.fail_series_voice(id, 'Limit') from public.episode_variants where status = 'voicing';
select is((select count(*)::int from public.claim_series_voice(10)), 0, 'nach drei Versuchen ist Schluss');
select public.advance_series();
select results_eq($$select status, error from public.episodes where number = 2$$, $$values ('failed'::text, 'Limit'::text)$$, 'der Fehler steht an der Folge');
set local role authenticated;
select is(public.decide_episode(id, 'discard'), 'discarded', 'verwerfen') from folge where n = 2;
reset role;

select pg_temp.neu(n) from generate_series(3, 7) n;
select pg_temp.fertig(id) from folge where n between 3 and 7;
update public.episodes set approved_at = now() where number between 3 and 6;
set local role authenticated;
select lives_ok($$select public.save_series('50000000-0000-0000-0000-00000000000a', 'follow_the_money', '{1,2,3,4,5,6,7}', '18:00', 'auto', '[{"language": "de", "voice": "a", "accounts": ["51000000-0000-0000-0000-00000000000a"]}, {"language": "en", "voice": "a"}]')$$, 'nach fünf Freigaben geht Vollautomatisch');
reset role;
select pg_temp.neu(8);
select pg_temp.fertig(id) from folge where n = 8;
select is((select status from public.episodes where number = 8), 'scheduled', 'vollautomatisch ohne Freigabe geplant');

-- Beispiel-Ideen nachholen (D-080)
insert into public.daily_ideas (user_id, brand_id, source, idea_date, position, title, hook, script, generator, created_at)
values ('00000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-00000000000b', 'daily', '2031-01-10', 1, 'T', 'H', 'S', 'demo-fallback', '2031-01-10 10:00+00');
select is(array[public.idea_retry_due('2031-01-10 10:01+00'), public.idea_retry_due('2031-01-10 10:20+00')], array[false, true], 'erst nach dem Lauf, dann alle 5 Minuten');
select is(array[public.idea_retry_due('2031-01-10 11:20+00'), public.idea_retry_due('2031-01-10 11:30+00')], array[false, true], 'nach einer halben Stunde alle 15 Minuten');
select is(array[public.idea_retry_due('2031-01-10 15:30+00'), public.idea_retry_due('2031-01-10 16:00+00'), public.idea_retry_due('2031-01-11 10:00+00')], array[false, true, false], 'später stündlich, am nächsten Tag nicht mehr');
update public.daily_ideas set status = 'accepted' where idea_date = '2031-01-10';
select is(public.idea_retry_due('2031-01-10 10:20+00'), false, 'angenommene Idee wird nicht ersetzt');
select ok(not has_function_privilege('authenticated', 'public.idea_retry_due(timestamptz)', 'execute') and not has_function_privilege('authenticated', 'public.invoke_idea_retry()', 'execute'), 'Clients können das Nachholen nicht auslösen');

-- ---------------------------------------------------------------------------
-- Themenvorrat und Skripte (D-086)
-- ---------------------------------------------------------------------------
delete from public.series;
create temp table vorrat (id uuid);
grant all on vorrat to authenticated;
insert into public.series (user_id, brand_id, template_id, weekdays)
  values ('00000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-00000000000a', 'follow_the_money', '{1,2,3,4,5,6,7}');
insert into vorrat select id from public.series;
insert into public.series_channels (user_id, series_id, language, voice_id)
  select '00000000-0000-0000-0000-00000000000a', id, 'de', 'a' from vorrat;

select is(public.propose_topics(id, '[{"title": "Eis", "facts": [{"id": "a", "check": null}], "brief": {}}, {"title": "eis", "facts": [], "brief": {}}, {"title": "Brot", "facts": [{"id": "b"}], "brief": {}}]'), 2, 'Vorschläge ohne Doppelte') from vorrat;
select results_eq($$select title, status from public.series_topics order by title$$, $$values ('Brot'::text, 'proposed'::text), ('Eis', 'proposed')$$, 'immer nur als Vorschlag');
create temp table thema as select title, id from public.series_topics;
grant select on thema to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from public.series_topics), 0, 'B sieht die Themen von A nicht');
select throws_ok(format('select public.decide_topic(%L, ''reject'')', id), 'P0002', null, 'B entscheidet nichts für A') from thema where title = 'Eis';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok(format('select public.decide_topic(%L, ''approve'')', id), '22023', 'not_checked', 'ohne nachgelesene Quellen keine Freigabe') from thema where title = 'Eis';
select throws_ok($$update public.series_topics set status = 'verified'$$, '42501', null, 'Clients ändern Themen nur über die Funktion');
select throws_ok($$select public.claim_series_topic_work()$$, '42501', null, 'Clients übernehmen keine Arbeit');
select throws_ok($$select public.propose_topics('00000000-0000-0000-0000-000000000000', '[]')$$, '42501', null, 'Clients schlagen nichts am Server vorbei vor');
select throws_ok($$select public.save_series_script('00000000-0000-0000-0000-000000000000', 'x', '{}', '{}')$$, '42501', null, 'Clients legen kein Skript an');
reset role;

select is(public.claim_series_topic_work() ->> 'kind', 'check', 'zuerst werden Quellen nachgelesen');
select is(public.claim_series_topic_work() ->> 'kind', 'check', 'dann das nächste Thema');
select is(public.claim_series_topic_work() ->> 'kind', 'search', 'dann die Suche nach neuen');
select is(public.claim_series_topic_work(), null, 'und jede Arbeit nur einmal');
select is((select count(*)::int from public.format_templates where id = 'ai_hack' and admin_only), 1, 'AI-Hack ist vorerst nur für den Betreiber');
select ok((select voices -> 0 -> 'roles' ?& array['frage', 'erklaerer'] from public.format_templates where id = 'ai_hack'), 'mit den zwei Rollen des Skripts');

select public.save_topic_check(id, '[{"id": "a", "check": "found"}, {"id": "b", "check": "missing"}]') from thema where title = 'Brot';
select public.save_topic_check(id, '[{"id": "a", "check": "found"}, {"id": "b", "check": "unreadable"}]') from thema where title = 'Eis';
set local role authenticated;
select throws_ok(format('select public.decide_topic(%L, ''approve'')', id), '22023', 'not_checked', 'eine fehlende Zahl sperrt das Thema') from thema where title = 'Brot';
select is(public.decide_topic(id, 'approve'), 'verified', 'Freigabe nach der Prüfung') from thema where title = 'Eis';
select is(public.decide_topic(id, 'reject'), 'rejected', 'Ablehnen geht immer') from thema where title = 'Brot';
reset role;

select is(public.claim_series_topic_work() ->> 'template', 'follow_the_money', 'aus dem geprüften Thema wird ein Skript, mit Vorlage');
select is((select count(*)::int from public.series_topic_work() where kind = 'script'), 0, 'nie zwei Skripte gleichzeitig');
select throws_ok(format('select public.save_series_script(%L, ''x'', ''{"nummer": 9, "fassungen": {"de": {}}}'', ''{}'')', id), '40001', 'number_taken', 'falsche Folgennummer') from thema where title = 'Eis';
select isnt(public.save_series_script(id, 'Folge', '{"nummer": 1, "fassungen": {"de": {}}}', '{}'), null, 'Folge angelegt') from thema where title = 'Eis';
select is((select status from public.series_topics where title = 'Eis'), 'used', 'Thema verbraucht');
select is(public.save_series_script(id, 'Folge', '{"nummer": 2, "fassungen": {"de": {}}}', '{}'), null, 'jedes Thema nur einmal') from thema where title = 'Eis';
set local role authenticated;
select throws_ok(format('select public.decide_topic(%L, ''reject'')', id), '22023', 'too_late', 'benutzte Themen bleiben') from thema where title = 'Eis';
reset role;

update public.series_topics set status = 'verified', attempts = 0, claimed_at = null where title = 'Brot';
update public.series set stock = 1;
select is((select count(*)::int from public.series_topic_work() where kind = 'script'), 0, 'bei vollem Vorrat kein weiteres Skript');

select is((select data ->> 'count' from public.due_series_notifications('2030-07-15 10:00+00') where data ->> 'status' = 'topics'), '1', 'Erinnerung bei knappem Vorrat');
select is((select count(*)::int from public.due_series_notifications('2030-07-15 01:00+00') where data ->> 'status' = 'topics'), 0, 'nicht in der Nacht');
update public.series set active = false;
select is((select count(*)::int from public.series_topic_work()), 0, 'pausiert ruht auch der Vorrat');

-- Abos, Verbrauch und Münzen (D-084). A ist Admin, B ein normaler Nutzer.
insert into public.projects (id, user_id, title) values ('70000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Export 1'),
  ('70000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-00000000000b', 'Export 2'),
  ('70000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Projekt A');
create function pg_temp.use(kind text, ref text, coins boolean default false, cost numeric default 0) returns jsonb language sql as
  $$select public.consume_usage('00000000-0000-0000-0000-00000000000b', kind, ref, coins, cost)$$;
create function pg_temp.sub(p_contract uuid, p_active boolean, p_plan text) returns void language sql as
  $$select public.apply_subscription(p_contract, 'sub_' || right(p_contract::text, 2), 'cus_b', p_active, p_plan, 'monthly', 1499, now() + interval '30 days', false, false)$$;
create function pg_temp.plan_b() returns text language sql as
  $$select plan from public.profiles where user_id = '00000000-0000-0000-0000-00000000000b'$$;

select is((select array[limits_enforced, sales_open, live_allowed] from public.billing_settings), array[false, false, false], 'ausgeliefert ist alles aus: keine Sperren, kein Verkauf, kein echtes Geld');
select results_eq($$select id, quotas #>> '{export,limit}', quotas #>> '{preset_video,limit}' from public.plans where id in ('free', 'creator', 'autopilot') order by id$$,
  $$values ('autopilot', '60', '30'), ('creator', '30', null), ('free', '1', '3')$$, 'Kontingente wie auf der Abo-Seite');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok($$select * from public.billing_settings$$, '42501', null, 'Clients sehen die Schalter nicht');
select throws_ok($$select public.consume_usage('00000000-0000-0000-0000-00000000000b', 'export', 'x')$$, '42501', null, 'Clients buchen keinen Verbrauch');
select throws_ok($$select public.refund_usage('00000000-0000-0000-0000-00000000000b', 'export', 'x')$$, '42501', null, 'Clients geben sich nichts zurück');
select throws_ok($$select public.apply_coin_purchase(gen_random_uuid(), 'pi', 'cus', false)$$, '42501', null, 'Clients schreiben sich keine Münzen gut');
select throws_ok($$insert into public.coin_ledger (user_id, delta, reason, ref) values ('00000000-0000-0000-0000-00000000000b', 100, 'purchase', gen_random_uuid())$$, '42501', null, 'auch nicht direkt');
select throws_ok($$insert into public.contracts (user_id, kind, plan, billing, amount_cents, status) values ('00000000-0000-0000-0000-00000000000b', 'subscription', 'autopilot', 'yearly', 1, 'paid')$$, '42501', null, 'Verträge schreibt nur der Server');
select throws_ok($$select public.start_export('70000000-0000-0000-0000-00000000000a')$$, 'P0002', null, 'kein Export für fremde Projekte');
select is(public.start_export('70000000-0000-0000-0000-00000000000b') ->> 'source', 'open', 'vor dem Start zählt nichts gegen das Kontingent');
select is(public.billing_overview() ->> 'canBuy', 'false', 'B kann vor dem Start nicht kaufen');
reset role;
select set_config('request.jwt.claims', '', true);

update public.billing_settings set limits_enforced = true;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok($$update public.projects set output_path = 'x.mp4' where id = '70000000-0000-0000-0000-0000000000b2'$$, 'P0001', 'plan_limit_export', 'ohne gebuchten Export kein fertiges Video');
select is(public.start_export('70000000-0000-0000-0000-0000000000b2') ->> 'source', 'plan', 'der erste Export der Woche ist frei');
select lives_ok($$update public.projects set output_path = '00000000-0000-0000-0000-00000000000b/x.mp4' where id = '70000000-0000-0000-0000-0000000000b2'$$, 'gebucht: Video wird gespeichert');
select throws_ok($$update public.projects set output_path = '00000000-0000-0000-0000-00000000000a/x.mp4' where id = '70000000-0000-0000-0000-0000000000b2'$$, '42501', null, 'B kann kein Video von A verwenden');
select throws_ok($$update public.projects set output_path = '00000000-0000-0000-0000-00000000000b/../00000000-0000-0000-0000-00000000000a/x.mp4' where id = '70000000-0000-0000-0000-0000000000b2'$$, '42501', null, 'auch nicht über Umwege');
select throws_ok($$insert into public.posts (user_id, platform, video_path) values ('00000000-0000-0000-0000-00000000000b', 'instagram', '00000000-0000-0000-0000-00000000000a/x.mp4')$$, '42501', null, 'und nicht im Post-Log');
select is(public.start_export('70000000-0000-0000-0000-0000000000b2') ->> 'source', 'repeat', 'Nachbessern am selben Tag zählt nicht');
reset role;
select set_config('request.jwt.claims', '', true);
select is(pg_temp.use('export', 'neu') - 'resetsAt', '{"allowed": false, "reason": "limit", "used": 1, "limit": 1, "coinPrice": 1, "coins": 0}'::jsonb, 'zweiter Export der Woche ist gesperrt, mit Preis in Münzen');
select is(public.consume_usage('00000000-0000-0000-0000-00000000000a', 'export', 'neu') ->> 'source', 'open', 'Admins haben keine Grenzen');
update public.usage_events set created_at = now() - interval '8 days' where ref = '70000000-0000-0000-0000-0000000000b2';
select is(pg_temp.use('export', 'nächste Woche') ->> 'source', 'plan', 'neue Woche, neuer Export');

select is((select array_agg(pg_temp.use('post', n::text) ->> 'allowed' order by n) from generate_series(1, 4) n), array['true', 'true', 'true', 'false'], 'dreimal posten insgesamt');
select ok(public.refund_usage('00000000-0000-0000-0000-00000000000b', 'post', '2') and not public.refund_usage('00000000-0000-0000-0000-00000000000b', 'post', '2'), 'zurückgeben geht genau einmal');
select is(pg_temp.use('post', '5') ->> 'allowed', 'true', 'danach ist wieder einer frei');

update public.billing_settings set trial_budget_cents = 40;
select is((select array_agg(coalesce(r ->> 'reason', 'ok') order by n) from (select n, pg_temp.use('preset_video', 'folge' || n, false, 17) r from generate_series(1, 3) n) x), array['ok', 'ok', 'budget'], 'das Testbudget deckelt alle Gratis-Videos zusammen');

insert into public.contracts (id, user_id, kind, plan, billing, amount_cents) values
  ('80000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'subscription', 'creator', 'monthly', 1499);
select pg_temp.sub('80000000-0000-0000-0000-000000000001', false, 'creator');
select is(pg_temp.plan_b(), 'free', 'abgebrochener Kauf ändert nichts');
-- Im Test steht die Uhr still: Gratis-Verbrauch vor den Kauf legen
update public.usage_events set created_at = created_at - interval '1 minute';
select pg_temp.sub('80000000-0000-0000-0000-000000000001', true, 'creator'), pg_temp.sub('80000000-0000-0000-0000-000000000001', true, 'creator');
select is(pg_temp.plan_b(), 'creator', 'bezahlt: Abo gilt, auch bei doppelter Meldung');
select is(pg_temp.use('preset_video', 'mit abo') ->> 'limit', null, 'fertige Videos gibt es bei Creator nur mit Münzen');
select is((select array_agg(pg_temp.use('export', 'c' || n) ->> 'allowed' order by n) from generate_series(1, 31) n), array_fill('true'::text, array[30]) || 'false'::text, '30 Exporte im Monat, Gratis-Verbrauch vorher zählt nicht');

insert into public.contracts (id, user_id, kind, coins, amount_cents) values
  ('80000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b', 'coins', 50, 499);
select public.apply_coin_purchase('80000000-0000-0000-0000-000000000002', 'pi_1', 'cus_b', false), public.apply_coin_purchase('80000000-0000-0000-0000-000000000002', 'pi_1', 'cus_b', false);
select is(public.coin_balance('00000000-0000-0000-0000-00000000000b'), 50, 'Münzen kommen genau einmal an');
select is(pg_temp.use('preset_video', 'münze') ->> 'allowed', 'false', 'ohne Zustimmung werden keine Münzen ausgegeben');
select is(pg_temp.use('preset_video', 'münze', true) ->> 'coins', '30', 'ein fertiges Video kostet 20 Münzen');
select ok(public.refund_usage('00000000-0000-0000-0000-00000000000b', 'preset_video', 'münze'), 'Video gescheitert');
select is(public.coin_balance('00000000-0000-0000-0000-00000000000b'), 50, 'Münzen sind wieder da');
select is(pg_temp.use('export', 'mit münze', true) ->> 'source', 'coins', 'über dem Limit geht es mit Münzen weiter');
select is(public.close_contract('80000000-0000-0000-0000-000000000002', 'withdrawn'), 49, 'Widerruf nimmt nur unbenutzte Münzen zurück');
select is(public.close_contract('80000000-0000-0000-0000-000000000002', 'refunded'), 49, 'ein zweites Mal ändert nichts');
select is(public.coin_balance('00000000-0000-0000-0000-00000000000b'), 0, 'danach ist das Konto leer');

select pg_temp.sub('80000000-0000-0000-0000-000000000001', true, 'autopilot');
select is(pg_temp.plan_b(), 'autopilot', 'Wechsel im Kundenportal kommt an');
select public.close_contract('80000000-0000-0000-0000-000000000001', 'withdrawn'), pg_temp.sub('80000000-0000-0000-0000-000000000001', false, 'autopilot');
select is(pg_temp.plan_b(), 'free', 'nach dem Widerruf wieder Gratis');
select is((select status from public.contracts where id = '80000000-0000-0000-0000-000000000001'), 'withdrawn', 'das Ende von Stripe überschreibt den Widerruf nicht');

-- Monat ab Abschluss, auch am Monatsende und über die Zeitumstellung
insert into public.contracts (id, user_id, kind, plan, billing, amount_cents, status, paid_at) values
  ('80000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000b', 'subscription', 'creator', 'yearly', 11999, 'paid', now());
create function pg_temp.window_ok() returns boolean language plpgsql as $$
declare d integer; w record;
begin
  for d in 0..800 loop
    update public.contracts set paid_at = now() - make_interval(days => d) where id = '80000000-0000-0000-0000-000000000003';
    select * into w from public.usage_window('00000000-0000-0000-0000-00000000000b', 'month');
    if w.starts > now() or w.resets <= now() or w.resets - w.starts > interval '31 days 2 hours' then return false; end if;
  end loop;
  return true;
end $$;
select ok(pg_temp.window_ok(), 'der Zählmonat umfasst immer genau jetzt');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is(public.billing_overview() #>> '{subscription,id}', '80000000-0000-0000-0000-000000000003', 'B sieht das eigene Abo');
select throws_ok($$select stripe_customer_id from public.contracts$$, '42501', null, 'Stripe-Kennungen bleiben auf dem Server');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(id)::int from public.contracts) + (select count(*)::int from public.coin_ledger), 0, 'A sieht nichts von B');
select throws_ok($$select public.set_app_secret('stripe_secret_key', 'sk_live_123')$$, '22023', 'stripe_test_only', 'echte Stripe-Schlüssel sind gesperrt');
select lives_ok($$select public.set_app_secret('stripe_secret_key', 'sk_test_123')$$, 'Testschlüssel gehen');
select is(public.billing_overview() ->> 'canBuy', 'true', 'mit Schlüssel kann der Admin testen');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select lives_ok($$select public.set_app_secret('stripe_webhook_secret', 'whsec_123')$$, 'der Server legt das Webhook-Geheimnis ab');
select throws_ok($$select public.set_app_secret('gemini_api_key', 'abcdef')$$, '42501', null, 'andere Schlüssel nicht');
reset role;
set local role anon;
select throws_ok($$select public.billing_overview()$$, '42501', null, 'anon sieht keine Abrechnung');
reset role;

-- Treue-Münzen (D-145)
select set_config('request.jwt.claims', '', true);
delete from public.contracts where user_id = '00000000-0000-0000-0000-00000000000b';
select public.sync_plan('00000000-0000-0000-0000-00000000000b');
delete from public.coin_ledger where user_id = '00000000-0000-0000-0000-00000000000b';
insert into public.contracts (id, user_id, kind, plan, billing, amount_cents) values
  ('80000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000b', 'subscription', 'creator', 'monthly', 1499);
create function pg_temp.bill(p_paid boolean, p_days integer, p_active boolean default true) returns void language sql as
  $$select public.apply_subscription('80000000-0000-0000-0000-000000000004', 'sub_04', 'cus_b', p_active, 'creator', 'monthly', 1499, now() + make_interval(days => p_days), false, false, p_paid)$$;
create function pg_temp.coins() returns integer language sql as
  $$select public.coin_balance('00000000-0000-0000-0000-00000000000b')$$;

select pg_temp.bill(false, 14);
select is(pg_temp.coins(), 0, 'im Testzeitraum gibt es noch keine Münzen');
select pg_temp.bill(true, 30), pg_temp.bill(true, 30);
select is(pg_temp.coins(), 60, 'erste Abbuchung: Monat 1, auch bei doppelter Meldung nur einmal');
select pg_temp.bill(false, 60);
select is(pg_temp.coins(), 60, 'offene Rechnung: nichts');
select pg_temp.bill(true, 60);
select is(pg_temp.coins(), 160, 'nächste Abbuchung: Monat 2');
select pg_temp.bill(true, 90);
select is(pg_temp.coins(), 300, 'Monat 3');

insert into public.contracts (id, user_id, kind, coins, amount_cents) values
  ('80000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000b', 'coins', 50, 499);
select public.apply_coin_purchase('80000000-0000-0000-0000-000000000005', 'pi_5', 'cus_b', false);
update public.billing_settings set limits_enforced = true;
select pg_temp.use('preset_video', 'treue', true);
select is(public.gift_coins('00000000-0000-0000-0000-00000000000b'), 280, 'geschenkte Münzen gehen zuerst raus');
select public.refund_usage('00000000-0000-0000-0000-00000000000b', 'preset_video', 'treue');
select is(public.gift_coins('00000000-0000-0000-0000-00000000000b'), 300, 'und kommen als geschenkte zurück');

select pg_temp.bill(false, 90, false);
select is(pg_temp.coins(), 50, 'Abo zu Ende: Geschenk verfällt, Gekauftes bleibt');
select is((select count(*)::int from public.loyalty), 0, 'die Treue fängt neu an');
select is(public.close_contract('80000000-0000-0000-0000-000000000005', 'withdrawn'), 50, 'der Widerruf erstattet die gekauften');

-- Jahresabo: eine Abbuchung, Gutschrift trotzdem jeden Monat
insert into public.contracts (id, user_id, kind, plan, billing, amount_cents, status, paid_at, paid_up, current_period_end) values
  ('80000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-00000000000b', 'subscription', 'autopilot', 'yearly', 31999, 'paid', now(), true, now() + interval '1 year');
select public.grant_all_due_coins(), public.grant_all_due_coins();
select is(pg_temp.coins(), 160, 'Jahresabo: Monat 1 sofort, nicht doppelt');
update public.loyalty set started_at = started_at - interval '3 months', next_at = next_at - interval '3 months';
select public.grant_all_due_coins(), public.grant_all_due_coins();
select is(pg_temp.coins(), 420, 'fällig: Monat 2, Versäumtes wird nicht nachgeholt');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is(public.billing_overview() #>> '{loyalty,nextCoins}', '360', 'die App sieht den nächsten Schritt');
select throws_ok($$select public.grant_due_coins('00000000-0000-0000-0000-00000000000b')$$, '42501', null, 'Clients schenken sich nichts');
reset role;

-- Übrige Kontingente (D-089). Grenzen sind noch an, B ist Gratis.
select set_config('request.jwt.claims', '', true);
delete from public.contracts where user_id = '00000000-0000-0000-0000-00000000000b';
select public.sync_plan('00000000-0000-0000-0000-00000000000b');
delete from public.usage_events where user_id = '00000000-0000-0000-0000-00000000000b';
delete from public.coin_ledger where user_id = '00000000-0000-0000-0000-00000000000b';
update public.billing_settings set trial_budget_cents = 2000;
update public.profiles set plan = 'studio' where user_id = '00000000-0000-0000-0000-00000000000b';
insert into public.brands (id, user_id, name, niche) values
  ('60000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'N1', 'Fitness'),
  ('60000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-00000000000b', 'N2', 'Kochen');
update public.profiles set plan = 'free' where user_id = '00000000-0000-0000-0000-00000000000b';
create function pg_temp.daily(brand text, day date) returns integer language sql as
  $$select public.start_daily_ideas('00000000-0000-0000-0000-00000000000b', brand::uuid, day)$$;
create function pg_temp.custom(coins boolean default false) returns jsonb language sql as
  $$select public.start_custom_idea('00000000-0000-0000-0000-00000000000b', coins)$$;

select is(pg_temp.daily('60000000-0000-0000-0000-00000000000b', current_date), 1, 'Gratis: eine Tagesidee pro Woche');
select is(pg_temp.daily('60000000-0000-0000-0000-00000000000b', current_date), 1, 'derselbe Tag zählt nicht noch einmal');
select is(pg_temp.daily('60000000-0000-0000-0000-0000000000b2', current_date), 0, 'zweite Nische geht leer aus');
select is(pg_temp.custom() ->> 'allowed', 'false', 'eigene Idee teilt sich das Wochenkontingent');
insert into public.coin_ledger (user_id, delta, reason, ref) values ('00000000-0000-0000-0000-00000000000b', 2, 'purchase', gen_random_uuid());
select is(pg_temp.custom() ->> 'coinPrice', '2', 'mit Preis in Münzen');
select is(pg_temp.custom(true) ->> 'source', 'coins', 'mit 2 Münzen geht es weiter');
select is(pg_temp.custom() ->> 'allowed', 'true', 'das Paket deckt drei Ideen');

select results_eq($$select public.claim_trend_run('60000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', d, 0.1, 100) from unnest(array[current_date, current_date + 5]) with ordinality u(d, n) order by n$$,
  $$values ('claimed'::text), ('limit')$$, 'Gratis: eine Trend-Suche zum Testen');
select is(public.trend_result_limit('00000000-0000-0000-0000-00000000000b'), 8, 'mit 8 Beispielen');

update public.profiles set plan = 'creator' where user_id = '00000000-0000-0000-0000-00000000000b';
select is(pg_temp.daily('60000000-0000-0000-0000-0000000000b2', current_date), 3, 'mit Abo alle drei');
select is(public.trend_result_limit('00000000-0000-0000-0000-00000000000b'), null, 'und alle Beispiele');

update public.billing_settings set limits_enforced = false;
select is(pg_temp.daily('60000000-0000-0000-0000-0000000000b2', current_date + 1), 3, 'ohne Grenzen wie bisher');

-- Gemeldete KI-Inhalte (D-087)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok(
  $$insert into public.content_reports (kind, ref, reason, note) values ('idea', '10000000-0000-0000-0000-00000000000b', 'wrong', 'stimmt nicht')$$,
  'A meldet einen Inhalt');
select throws_ok(
  $$insert into public.content_reports (kind, ref, reason) values ('idea', '10000000-0000-0000-0000-00000000000b', 'other')$$,
  '23505', null, 'dasselbe Stück nur einmal');
select throws_ok(
  $$insert into public.content_reports (user_id, kind, ref, reason) values ('00000000-0000-0000-0000-00000000000b', 'idea', gen_random_uuid(), 'other')$$,
  '42501', null, 'niemand meldet im Namen anderer');
select throws_ok($$update public.content_reports set handled_at = now()$$, '42501', null, 'erledigt setzt nur der Server');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from public.content_reports), 0, 'B sieht die Meldung von A nicht');
reset role;
select set_config('request.jwt.claims', '', true);

-- Konto löschen (D-087): Alles, was am Konto hängt, geht mit, auch mit Daten in vielen Tabellen
select lives_ok(
  $$delete from auth.users where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')$$,
  'Konten mit Daten lassen sich löschen');
create function pg_temp.leftovers() returns text language plpgsql as $$
declare t record; n bigint; rest text := '';
begin
  for t in select table_name from information_schema.columns where table_schema = 'public' and column_name = 'user_id' loop
    execute format('select count(*) from public.%I where user_id in (%L, %L)', t.table_name,
      '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b') into n;
    if n > 0 then rest := rest || t.table_name || ' '; end if;
  end loop;
  return rest;
end $$;
select is(pg_temp.leftovers(), '', 'keine Zeile mit den gelöschten Konten bleibt zurück');

-- Sicherheits-Durchgang (D-100): gilt auch für jede künftige Tabelle und Function
select is((select string_agg(relname, ' ') from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity), null, 'jede Tabelle hat RLS');
select is((select string_agg(relname, ' ') from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'v', 'm', 'p')
  and has_table_privilege('anon', oid, 'select, insert, update, delete, truncate')), null, 'ohne Anmeldung ist keine Tabelle erreichbar');
select is((select string_agg(relname, ' ') from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'v', 'm', 'p')
  and has_table_privilege('authenticated', oid, 'truncate, references, trigger')), null, 'Clients können keine Tabelle leeren');
select is((select string_agg(proname, ' ') from pg_proc where pronamespace = 'public'::regnamespace and prosecdef
  and has_function_privilege('anon', oid, 'execute')), null, 'ohne Anmeldung ist keine Server-Function aufrufbar');
select is((select string_agg(proname, ' ' order by proname) from pg_proc where pronamespace = 'public'::regnamespace and prosecdef
  and has_function_privilege('authenticated', oid, 'execute')),
  'billing_overview decide_episode decide_topic delete_app_secret disable_demo enable_demo has_render_space save_push_subscription save_series set_account_language set_app_secret set_series_active start_export',
  'nur diese Functions mit Serverrechten sind für Clients gedacht');

-- Fehlt der Admin-Eintrag, wird die nächste Anmeldung nicht zum Admin
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1', 'c1@example.com');
delete from public.app_admins;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c2', 'c2@example.com');
select is((select count(*)::int from public.app_admins), 0, 'kein Admin aus Versehen');

-- Kosten der Trend-Suche bleiben beim Löschen der Nische im Budget
insert into public.brands (id, user_id, name, niche) values ('60000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'C', 'Kochen');
select is(public.claim_trend_run('60000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', '2040-01-10', 0.06, 0.10), 'claimed', 'Suche für C');
delete from public.brands where id = '60000000-0000-0000-0000-0000000000c1';
insert into public.brands (id, user_id, name, niche) values ('60000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c1', 'C', 'Kochen');
select is(public.claim_trend_run('60000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c1', '2040-01-10', 0.06, 0.10), 'budget', 'neu angelegte Nische umgeht das Budget nicht');
insert into public.ai_usage (user_id, kind, count) values ('00000000-0000-0000-0000-0000000000c1', 'trends', 12)
  on conflict (user_id, day, kind) do update set count = 12;
select is(public.claim_trend_run('60000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c1', '2040-02-10', 0.06, 0.10), 'limit', 'höchstens zwölf Suchen je Konto und Tag');

-- Konten der Nische speichern (Upsert wie in der App)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
insert into public.brand_accounts (brand_id, platform, handle) values ('60000000-0000-0000-0000-0000000000c2', 'instagram', 'alt');
select lives_ok($$insert into public.brand_accounts (brand_id, platform, handle) values ('60000000-0000-0000-0000-0000000000c2', 'instagram', 'neu')
  on conflict (brand_id, platform) do update set brand_id = excluded.brand_id, platform = excluded.platform, handle = excluded.handle$$, 'Kontonamen lassen sich ändern');
reset role;

-- Speichergrenze je Konto
insert into storage.objects (bucket_id, name, metadata)
  select 'renders', '00000000-0000-0000-0000-0000000000c1/' || g || '.mp4', '{"size": 1000}' from generate_series(1, 199) g;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select is(public.has_render_space(), true, 'bis 200 Videos ist Platz');
reset role;
insert into storage.objects (bucket_id, name, metadata) values ('renders', '00000000-0000-0000-0000-0000000000c1/200.mp4', '{"size": 1000}');
set local role authenticated;
select is(public.has_render_space(), false, 'danach nicht mehr');
reset role;

-- Bild der Nische (D-103)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select lives_ok($$update public.brands set icon = 'rocket', avatar = 'data:image/jpeg;base64,AAAA' where id = '60000000-0000-0000-0000-0000000000c2'$$, 'eigene Nische bekommt Symbol und Bild');
select throws_ok($$update public.brands set avatar = 'https://example.com/a.jpg' where id = '60000000-0000-0000-0000-0000000000c2'$$, '23514', null, 'nur Data-URL, keine fremde Adresse');
select throws_ok($$update public.brands set avatar = 'data:image/jpeg;base64,' || repeat('A', 150000) where id = '60000000-0000-0000-0000-0000000000c2'$$, '23514', null, 'Bild hat eine Höchstgröße');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
update public.brands set icon = 'skull' where id = '60000000-0000-0000-0000-0000000000c2';
reset role;
select is((select icon from public.brands where id = '60000000-0000-0000-0000-0000000000c2'), 'rocket', 'Fremde ändern das Bild nicht');

-- Main-Account (D-104)
delete from public.social_accounts where user_id = '00000000-0000-0000-0000-0000000000c1';
insert into public.social_accounts (id, user_id, platform, provider, external_profile_id, display_name, status)
  values ('70000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'instagram', 'instagram_token', 'm1', 'eins', 'connected');
select is((select main_account_id from public.profiles where user_id = '00000000-0000-0000-0000-0000000000c1'), '70000000-0000-0000-0000-0000000000c1'::uuid, 'erstes Konto wird Main-Account');
insert into public.social_accounts (id, user_id, platform, provider, external_profile_id, display_name, status)
  values ('70000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c1', 'youtube', 'google', 'm2', 'zwei', 'connected');
select is((select main_account_id from public.profiles where user_id = '00000000-0000-0000-0000-0000000000c1'), '70000000-0000-0000-0000-0000000000c1'::uuid, 'weitere Konten ändern nichts');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select lives_ok($$update public.profiles set main_account_id = '70000000-0000-0000-0000-0000000000c2' where user_id = '00000000-0000-0000-0000-0000000000c1'$$, 'Nutzer wählt selbst');
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000d4', 'main@example.com');
insert into public.social_accounts (id, user_id, platform, provider, external_profile_id, display_name, status)
  values ('70000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000d4', 'youtube', 'google', 'mb', 'fremd', 'connected');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select throws_ok($$update public.profiles set main_account_id = '70000000-0000-0000-0000-00000000000b' where user_id = '00000000-0000-0000-0000-0000000000c1'$$, '23503', null, 'fremdes Konto geht nicht');
reset role;
delete from public.social_accounts where id = '70000000-0000-0000-0000-0000000000c2';
select is((select main_account_id from public.profiles where user_id = '00000000-0000-0000-0000-0000000000c1'), '70000000-0000-0000-0000-0000000000c1'::uuid, 'bleibt eins übrig, wird es Main-Account');

select * from finish();
rollback;
