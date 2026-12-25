-- Längere Setup-Texte (D-053): Nische 500, Zielgruppe 4000, Tonalität 500 Zeichen.
-- Gleiche Werte wie PROFILE_LIMITS in apps/mobile/src/features/profile/schema.ts. Nur Lockerung, keine Daten betroffen.
alter table public.brands
  drop constraint brands_niche_check,
  drop constraint brands_audience_description_check,
  drop constraint brands_tone_check,
  add constraint brands_niche_check check (char_length(niche) between 1 and 500),
  add constraint brands_audience_description_check check (char_length(audience_description) <= 4000),
  add constraint brands_tone_check check (char_length(tone) <= 500);
