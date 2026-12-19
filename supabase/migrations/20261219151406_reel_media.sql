-- Vorlagen-Video und Vorschaubild pro Idee (D-049): gespiegelte Kopie des viralen Reels
alter table public.idea_references
  add column video_url text check (video_url is null or video_url ~ '^(https://|/demo/)'),
  add column thumbnail_url text check (thumbnail_url is null or thumbnail_url ~ '^(https://|/demo/)');

-- Öffentlicher Bucket nur für diese Kopien (öffentliche Reels, keine Nutzerdaten). Schreiben nur per
-- service_role in der Edge Function; Nutzer haben keine Insert/Update/Delete-Policy.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reel-media', 'reel-media', true, 20971520, array['video/mp4', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
