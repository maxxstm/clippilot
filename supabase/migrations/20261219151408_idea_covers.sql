-- Ersatz-Bild/-Video pro Idee, wenn es kein Vorlagen-Video gibt (D-050): Pexels (Videos, optionaler
-- Schlüssel) oder Openverse (CC-Fotos, ohne Schlüssel). Gespiegelt in reel-media wie die Vorlagen.
alter table public.daily_ideas
  add column visual_query text check (char_length(visual_query) <= 80),
  add column cover_video_url text check (cover_video_url is null or cover_video_url ~ '^(https://|/demo/)'),
  add column cover_image_url text check (cover_image_url is null or cover_image_url ~ '^(https://|/demo/)'),
  add column cover_credit text check (char_length(cover_credit) <= 200);

-- Pexels-Schlüssel als App-Schlüssel
alter table public.app_secrets drop constraint app_secrets_name_check;
alter table public.app_secrets add constraint app_secrets_name_check check (name in (
  'gemini_api_key', 'youtube_api_key', 'instagram_app_id', 'instagram_app_secret',
  'tiktok_client_key', 'tiktok_client_secret', 'apify_token', 'pexels_api_key'
));

create or replace function public.set_app_secret(secret_name text, secret_value text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing uuid;
  vault_name text := 'app:' || secret_name;
  v text := btrim(secret_value);
begin
  if not exists (select 1 from public.app_admins where user_id = auth.uid()) then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if secret_name not in ('gemini_api_key', 'youtube_api_key', 'instagram_app_id', 'instagram_app_secret',
                         'tiktok_client_key', 'tiktok_client_secret', 'apify_token', 'pexels_api_key') then
    raise exception 'unknown_secret' using errcode = '22023';
  end if;
  if v is null or char_length(v) < 4 or char_length(v) > 500 then
    raise exception 'invalid_value' using errcode = '22023';
  end if;
  select id into existing from vault.secrets where name = vault_name;
  if existing is null then
    perform vault.create_secret(v, vault_name);
  else
    perform vault.update_secret(existing, v);
  end if;
  insert into public.app_secrets (name, hint, updated_at, updated_by)
  values (secret_name, right(v, 4), now(), auth.uid())
  on conflict (name) do update set hint = excluded.hint, updated_at = now(), updated_by = excluded.updated_by;
end;
$$;

-- Demo-Ideen mit englischen Stichwörtern für die Bildsuche
create or replace function public.enable_demo()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  demo uuid;
  current_brand uuid;
  idea1 uuid;
  idea2 uuid;
  idea3 uuid;
  idea4 uuid;
  fmt uuid;
  today date := (now() at time zone 'Europe/Berlin')::date;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select id into demo from public.brands where user_id = uid and is_demo limit 1;
  if demo is not null then
    return demo;
  end if;
  select active_brand_id into current_brand from public.profiles where user_id = uid;

  insert into public.brands (user_id, name, niche, audience_description, audience_age_min, audience_age_max,
    audience_interests, audience_pain_points, tone, platforms, posting_frequency_per_week, is_demo)
  values (uid, 'Demo · Fit im Alltag', 'Fitness für Berufstätige', 'Angestellte zwischen 25 und 40 mit wenig Zeit',
    25, 40, array['Meal Prep', 'Homeworkout'], array['keine Zeit fürs Gym', 'Rückenschmerzen vom Sitzen'],
    'locker, motivierend', array['instagram', 'tiktok', 'youtube'], 5, true)
  returning id into demo;

  insert into public.brand_accounts (user_id, brand_id, platform, handle) values
    (uid, demo, 'instagram', 'fit.im.alltag'),
    (uid, demo, 'tiktok', 'fitimalltag'),
    (uid, demo, 'youtube', 'FitImAlltag'),
    (uid, demo, 'snapchat', 'fitalltag');

  insert into public.brand_formats (user_id, brand_id, name, intro, style, parts, next_part)
  values (uid, demo, 'Mythos-Montag', 'Stimmt das wirklich? Ich check das für dich.',
    'Green-Screen mit Schlagzeile, schnelle Schnitte, am Ende Daumen hoch oder runter', 8, 4)
  returning id into fmt;

  insert into public.daily_ideas (user_id, brand_id, idea_date, position, source, title, hook, script, shot_list,
    environment, caption, hashtags, platforms, best_time, generator, format_id, format_part, visual_query)
  values
    (uid, demo, today, 1, 'daily', 'Mythos-Montag – Part 3: 10.000 Schritte',
     'Stimmt das wirklich? Ich check das für dich.',
     E'Hook: „Stimmt das wirklich? Ich check das für dich.“\n\nMythos: Du brauchst jeden Tag 10.000 Schritte.\nFakt: Schon ab 7.000 Schritten sinkt das Risiko deutlich.\nTipp: Zwei Telefonate im Gehen und du bist da.\n\nCTA: „Welchen Mythos soll ich nächsten Montag checken?“',
     '[{"shot":"Hook","description":"Green-Screen mit Schlagzeile, skeptischer Blick","durationSeconds":3},{"shot":"Mythos","description":"Text-Overlay 10.000 Schritte, Daumen runter","durationSeconds":6},{"shot":"Fakt","description":"Schrittzähler am Handgelenk, Zahl einblenden","durationSeconds":8},{"shot":"Tipp","description":"Telefonieren beim Gehen im Büroflur","durationSeconds":6}]'::jsonb,
     'Büro oder Flur, Tageslicht von vorn, Handy auf Augenhöhe',
     E'10.000 Schritte am Tag – Pflicht oder Mythos? 👣 Was glaubst du?',
     array['#fitness', '#mythos', '#schritte', '#büroalltag', '#gesundheit'], array['instagram', 'tiktok', 'youtube'],
     '07:30', 'demo-seed', fmt, 3, 'walking city steps'),
    (uid, demo, today, 2, 'daily', '3 Übungen gegen Rückenschmerzen am Schreibtisch',
     'Du sitzt gerade krumm. Ja, du.',
     E'Hook: „Du sitzt gerade krumm. Ja, du.“\n\n1. Katze-Kuh im Sitzen, 10 Wiederholungen.\n2. Brustöffner an der Stuhllehne, 20 Sekunden.\n3. Nacken-Kinn-Rückzug, 10 Wiederholungen.\n\nCTA: „Speicher dir das für die nächste Mittagspause.“',
     '[{"shot":"Hook","description":"Seitliche Aufnahme, krumm am Laptop, dann aufrichten","durationSeconds":3},{"shot":"Übung 1","description":"Katze-Kuh im Bürostuhl, Zähler einblenden","durationSeconds":7},{"shot":"Übung 2","description":"Brustöffner, Timer-Overlay","durationSeconds":7},{"shot":"Übung 3","description":"Kinn-Rückzug frontal","durationSeconds":6}]'::jsonb,
     'Schreibtisch mit Bürostuhl, Ringlicht oder Fenster seitlich',
     E'Rücken verspannt vom Homeoffice? 🪑 Diese 3 Übungen dauern 2 Minuten. Welche probierst du zuerst?',
     array['#rücken', '#homeoffice', '#bürofitness', '#mobility', '#fitness'], array['instagram', 'tiktok'],
     '12:15', 'demo-seed', null, null, 'office stretching desk'),
    (uid, demo, today, 3, 'daily', 'Meal Prep in 20 Minuten für 3 Tage',
     'Drei Tage essen, eine Pfanne, zwanzig Minuten.',
     E'Hook: „Drei Tage essen, eine Pfanne, zwanzig Minuten.“\n\nZutaten zeigen, Hähnchen und Gemüse anbraten, Reis dazu, in drei Boxen aufteilen.\n\nCTA: „Folg mir für Teil 2 mit der vegetarischen Version.“',
     '[{"shot":"Hook","description":"Drei gefüllte Boxen von oben, Zeitraffer rückwärts","durationSeconds":3},{"shot":"Zutaten","description":"Flatlay der Zutaten mit Preisen","durationSeconds":5},{"shot":"Kochen","description":"Zeitraffer an der Pfanne","durationSeconds":10},{"shot":"Ergebnis","description":"Boxen schließen, in den Kühlschrank","durationSeconds":5}]'::jsonb,
     'Küche, Kamera von oben, warmes Licht',
     E'Meal Prep für Faule 🍱 3 Tage, 20 Minuten, unter 12 €. Rezept speichern!',
     array['#mealprep', '#einfachkochen', '#fitnessfood', '#büroessen', '#gesundessen'],
     array['instagram', 'tiktok', 'youtube'], '18:00', 'demo-seed', null, null, 'meal prep containers');

  select id into idea1 from public.daily_ideas where brand_id = demo and position = 1;
  select id into idea2 from public.daily_ideas where brand_id = demo and position = 2;
  select id into idea3 from public.daily_ideas where brand_id = demo and position = 3;

  insert into public.daily_ideas (user_id, brand_id, idea_date, position, source, prompt, title, hook, script,
    shot_list, environment, caption, hashtags, platforms, best_time, generator, visual_query)
  values (uid, demo, today, null, 'custom', 'Fitness-Snacks für unterwegs', 'Fünf Snacks, die in jede Tasche passen',
    'Hunger um 15 Uhr? Das hier hilft.',
    E'Hook: „Hunger um 15 Uhr? Das hier hilft.“\n\nFünf Snacks mit Eiweiß zeigen, je ein Satz dazu.\n\nCTA: „Welcher fehlt?“',
    '[{"shot":"Hook","description":"Uhr zeigt 15:00, Griff zur Schublade","durationSeconds":3},{"shot":"Snacks","description":"Fünf Snacks nacheinander auf den Tisch","durationSeconds":12}]'::jsonb,
    'Schreibtisch, Tageslicht', 'Snack-Ideen fürs Büro 🥜 Welcher ist dein Favorit?',
    array['#snacks', '#büro', '#protein', '#fitness'], array['instagram', 'tiktok'], '15:00', 'demo-seed', 'healthy snacks nuts')
  returning id into idea4;

  -- Quell-Videos und Beispiele (Demo: Suchlinks zu viralen Shorts und Reels)
  insert into public.idea_references (user_id, idea_id, url, platform, creator_handle, why_it_works, is_source, title, view_count)
  values
    (uid, idea1, 'https://www.youtube.com/results?search_query=10000+steps+myth+%23shorts&sp=CAM%253D', 'youtube', null,
     'Mythos-Check mit klarer Auflösung hält die Leute bis zum Ende.', true, '10.000 Schritte – Mythos oder Fakt?', 2400000),
    (uid, idea1, 'https://www.instagram.com/explore/tags/fitnessmythen/', 'instagram', null,
     'Mythos-Formate laufen auf Instagram besonders als Serie.', false, null, null),
    (uid, idea2, 'https://www.youtube.com/results?search_query=desk+back+pain+exercises+%23shorts&sp=CAM%253D', 'youtube', null,
     'Direkte Ansprache plus sofort nachmachbare Übung.', true, 'Back pain at your desk? Try this', 5100000),
    (uid, idea2, 'https://www.tiktok.com/tag/bürofitness', 'tiktok', null, 'Kurze Übungen mit Timer-Overlay.', false, null, null),
    (uid, idea3, 'https://www.youtube.com/results?search_query=meal+prep+20+minutes+%23shorts&sp=CAM%253D', 'youtube', null,
     'Ergebnis zuerst zeigen, dann der Weg dorthin.', true, 'Meal prep in 20 minutes', 3700000),
    (uid, idea4, 'https://www.instagram.com/explore/tags/proteinsnacks/', 'instagram', null,
     'Listen mit fünf Punkten werden oft gespeichert.', true, null, null);

  -- Posting-Verlauf für Serie und Wochenziel
  insert into public.posts (user_id, brand_id, platform, status, published_at, caption)
  select uid, demo, (array['instagram', 'tiktok', 'youtube'])[1 + (g % 3)], 'published',
         now() - make_interval(days => g, hours => 2), 'Demo-Post ' || g
  from generate_series(1, 4) g;

  update public.profiles
    set demo_return_brand_id = case when current_brand is not null
          and exists (select 1 from public.brands where id = current_brand and not is_demo) then current_brand end,
        active_brand_id = demo
    where user_id = uid;
  return demo;
end;
$$;
revoke execute on function public.enable_demo() from public, anon;
grant execute on function public.enable_demo() to authenticated;
