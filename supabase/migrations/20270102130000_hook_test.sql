-- Hook-Test und Instagram-Testreels (D-148): dasselbe Video mit zwei Einstiegen, beide nur für Nicht-Follower.
alter table public.posts
  add column trial boolean not null default false,
  -- Welcher Einstieg beim Hook-Test; null = normaler Beitrag oder einzelnes Testreel
  add column variant text check (variant in ('a', 'b')),
  -- Text im Bild, damit das Ergebnis auch nach einer Änderung am Projekt stimmt
  add column hook text check (char_length(hook) <= 120),
  add constraint posts_trial_instagram check (not trial or platform = 'instagram'),
  add constraint posts_variant_trial check (variant is null or trial);

-- Beim Hook-Test sind zwei Beiträge derselben Plattform zugleich geplant
drop index public.posts_one_planned;
create unique index posts_one_planned on public.posts (project_id, platform, coalesce(variant, ''))
  where status = 'planned';

alter table public.social_videos
  -- Testreels sehen nur Nicht-Follower, ihre Zahlen zählen deshalb nicht beim Lernen und bei der besten Uhrzeit
  add column trial boolean not null default false,
  -- Anteil in Prozent, der in den ersten 3 Sekunden weiterwischt (nur Instagram)
  add column skip_rate numeric(5, 2);
