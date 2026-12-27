-- Instagram liefert Vorschaubilder teils als WebP (D-063)
update storage.buckets
set allowed_mime_types = array['video/mp4', 'image/jpeg', 'image/png', 'image/webp']
where id = 'reel-media';
