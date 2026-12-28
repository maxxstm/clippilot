-- Zweite Vorlage „AI-Hack des Tages“ (D-098). Rein ergänzend: eine Zeile und ein Feld mehr in der Arbeit am Themenvorrat.

insert into public.format_templates (id, voices) values (
  'ai_hack',
  '[{"id": "a", "roles": {
    "frage": {"voice": "Puck", "style": {"de": "genervt und neugierig, wie einer Freundin erzählt, zügig", "en": "annoyed but curious, like telling a friend, quick"}},
    "erklaerer": {"voice": "Kore", "style": {"de": "ruhig, klar und freundlich, zügig, keine Werbestimme", "en": "calm, clear and friendly, brisk, not an advert voice"}}
  }}]'
)
on conflict (id) do nothing;

-- Wie bisher, nennt jetzt zusätzlich die Vorlage: Sie bestimmt, wie gesucht, geprüft und geschrieben wird
create or replace function public.claim_series_topic_work()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  w record;
  s public.series;
begin
  perform pg_advisory_xact_lock(hashtext('clippilot_series'));
  select * into w from public.series_topic_work() limit 1;
  if w.kind is null then
    return null;
  end if;
  select * into s from public.series where id = w.series_id;
  if w.kind = 'search' then
    update public.series set topics_searched_at = now() where id = s.id;
  else
    update public.series_topics set claimed_at = now(), attempts = attempts + 1, error = null where id = w.topic_id;
  end if;
  return jsonb_build_object(
    'kind', w.kind, 'seriesId', s.id, 'template', s.template_id, 'number', s.next_number,
    'topic', (select jsonb_build_object('id', t.id, 'title', t.title, 'brief', t.brief, 'facts', t.facts)
      from public.series_topics t where t.id = w.topic_id),
    -- Damit sich nichts wiederholt: alle bisherigen Themen, auch abgelehnte, und die Regie der letzten Folge
    'known', (select coalesce(jsonb_agg(x.title), '[]') from (
      select t.title from public.series_topics t where t.series_id = s.id
      union select e.title from public.episodes e where e.series_id = s.id) x),
    'lastDirection', (select e.direction from public.episodes e where e.series_id = s.id order by e.number desc limit 1));
end;
$$;
