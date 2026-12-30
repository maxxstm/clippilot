-- Bild je Nische (D-103): selbst gewähltes Symbol oder kleines Bild. Das Bild liegt verkleinert als Data-URL in der
-- Zeile, so verschwindet es mit Nische und Konto und braucht weder Bucket noch Aufräumen.
alter table public.brands
  add column icon text check (icon ~ '^[a-z0-9-]{1,40}$'),
  add column avatar text check (avatar ~ '^data:image/(jpeg|png|webp);base64,' and length(avatar) <= 150000);

grant update (icon, avatar) on public.brands to authenticated;
