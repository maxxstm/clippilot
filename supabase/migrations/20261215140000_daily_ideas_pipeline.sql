-- Phase 2: Pipeline für tägliche Ideen
-- - Herkunft jeder Idee (welcher IdeaGenerator)
-- - Cron-Secret automatisch im Vault, Prüf-Funktion für die Edge Function
-- - täglicher Cron-Job (pg_cron + pg_net) ruft die Edge Function generate-daily-ideas auf
-- - kuratierte Start-Referenzen pro Nische

alter table public.daily_ideas
  add column generator text not null default 'unknown' check (char_length(generator) <= 40);

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Cron-Secret einmalig zufällig erzeugen (kein manuelles Setup nötig)
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'clippilot_cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'clippilot_cron_secret',
      'Shared Secret zwischen pg_cron und der Edge Function generate-daily-ideas');
  end if;
end;
$$;

-- Nur für service_role: prüft das vom Cron mitgeschickte Secret
create or replace function public.verify_cron_secret(candidate text)
returns boolean
language sql
security definer
set search_path = ''
stable
as $$
  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'clippilot_cron_secret' and decrypted_secret = candidate
  );
$$;
revoke all on function public.verify_cron_secret(text) from public, anon, authenticated;
grant execute on function public.verify_cron_secret(text) to service_role;

-- Ruft die Edge Function auf. Basis-URL kommt aus dem Vault-Secret clippilot_functions_url,
-- z. B. https://<ref>.supabase.co/functions/v1 (gehostet) bzw. http://kong:8000/functions/v1 (lokal).
create or replace function public.invoke_daily_ideas()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_url text;
  secret text;
  request_id bigint;
begin
  select decrypted_secret into base_url from vault.decrypted_secrets where name = 'clippilot_functions_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'clippilot_cron_secret';
  if base_url is null or secret is null then
    raise notice 'clippilot_functions_url oder clippilot_cron_secret fehlt im Vault – übersprungen';
    return null;
  end if;
  select net.http_post(
    url := rtrim(base_url, '/') || '/generate-daily-ideas',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    body := jsonb_build_object('mode', 'all'),
    timeout_milliseconds := 150000
  ) into request_id;
  return request_id;
end;
$$;
revoke all on function public.invoke_daily_ideas() from public, anon, authenticated;

-- Täglich 04:00 UTC: Ideen sind ganzjährig spätestens um 06:00 deutscher Zeit da (05:00 MEZ / 06:00 MESZ)
select cron.schedule('clippilot-daily-ideas', '0 4 * * *', 'select public.invoke_daily_ideas()');

-- Kuratierte Start-Referenzen (global, user_id null).
-- TODO(phase-2): Hashtag-/Suchseiten als Startpunkt; durch konkrete virale Videos ersetzen (D-024).
insert into public.viral_references (niche, url, platform, creator_handle, notes) values
  ('allgemein', 'https://www.instagram.com/explore/tags/reels/', 'instagram', null, 'Aktuelle Reels mit hoher Reichweite – Hook in den ersten 2 Sekunden beachten.'),
  ('allgemein', 'https://www.tiktok.com/tag/fyp', 'tiktok', null, 'For-You-Feed-Trends: Tempo, Schnitte und Text-Overlays studieren.'),
  ('allgemein', 'https://www.youtube.com/hashtag/shorts', 'youtube', null, 'Shorts-Formate mit Loop-Ende als Vorbild.'),
  ('fitness', 'https://www.instagram.com/explore/tags/fitnessmotivation/', 'instagram', null, 'Vorher-nachher und schnelle Übungs-Demos funktionieren gut.'),
  ('fitness', 'https://www.tiktok.com/tag/homeworkout', 'tiktok', null, 'Kurze Workouts ohne Geräte, oft mit Timer-Overlay.'),
  ('fitness', 'https://www.youtube.com/hashtag/workout', 'youtube', null, 'Einfache Übungserklärungen mit klarer Struktur.'),
  ('food', 'https://www.instagram.com/explore/tags/einfacherezepte/', 'instagram', null, 'Rezepte in unter 30 Sekunden, Draufsicht-Perspektive.'),
  ('food', 'https://www.tiktok.com/tag/rezept', 'tiktok', null, 'ASMR-Kochgeräusche und schnelle Schnitte.'),
  ('food', 'https://www.youtube.com/hashtag/rezept', 'youtube', null, 'Schritt-für-Schritt mit Zutatenliste am Anfang.'),
  ('business', 'https://www.instagram.com/explore/tags/unternehmertum/', 'instagram', null, 'Talking-Head mit starker These im ersten Satz.'),
  ('business', 'https://www.tiktok.com/tag/selbststaendig', 'tiktok', null, 'Ehrliche Einblicke und Zahlen wecken Neugier.'),
  ('business', 'https://www.youtube.com/hashtag/business', 'youtube', null, 'Kurze Lektionen mit einer klaren Erkenntnis.'),
  ('beauty', 'https://www.instagram.com/explore/tags/makeuptutorial/', 'instagram', null, 'Transformation mit Reveal am Ende.'),
  ('beauty', 'https://www.tiktok.com/tag/skincare', 'tiktok', null, 'Routinen Schritt für Schritt, Produkte nah zeigen.'),
  ('reisen', 'https://www.instagram.com/explore/tags/reisetipps/', 'instagram', null, 'Geheimtipps-Listen mit schnellen Ortswechseln.'),
  ('reisen', 'https://www.tiktok.com/tag/reisetipps', 'tiktok', null, 'POV-Formate und Budget-Angaben.'),
  ('finanzen', 'https://www.instagram.com/explore/tags/finanztipps/', 'instagram', null, 'Ein Tipp pro Video, Zahlen groß einblenden.'),
  ('finanzen', 'https://www.tiktok.com/tag/finanzen', 'tiktok', null, 'Mythen aufklären, direkte Ansprache.'),
  ('tech', 'https://www.tiktok.com/tag/techtipps', 'tiktok', null, 'Bildschirmaufnahme plus Gesicht im Eck.'),
  ('tech', 'https://www.youtube.com/hashtag/techtips', 'youtube', null, 'Ein Trick pro Short, sofort zeigen statt erklären.');
