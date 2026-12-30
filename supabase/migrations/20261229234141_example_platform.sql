-- Bevorzugte Plattform für Beispiel-Reels auf Heute (D-105). Leer = wie bisher (alles gemischt).
alter table public.profiles
  add column example_platform text check (example_platform in ('instagram', 'youtube'));
grant update (example_platform) on public.profiles to authenticated;
