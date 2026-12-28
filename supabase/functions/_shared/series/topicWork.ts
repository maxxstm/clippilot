import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import type { ScriptWriter } from './script.ts';
import { checkFacts } from './sourceCheck.ts';
import { topicSchema, type Fact } from './topic.ts';
import type { TopicSource } from './topicSource.ts';

const workSchema = z.object({
  kind: z.enum(['script', 'check', 'search']),
  seriesId: z.uuid(),
  number: z.number().int().positive(),
  topic: z.object({ id: z.uuid(), title: z.string(), brief: z.unknown(), facts: z.unknown() }).nullable(),
  known: z.array(z.string()),
  lastDirection: z.unknown(),
});

type Admin = Pick<SupabaseClient, 'rpc'>;
type Deps = {
  admin: Admin;
  writer: ScriptWriter;
  source: TopicSource;
  today: string;
  check?: (facts: Fact[], today: string) => Promise<Fact[]>;
};
const PER_SEARCH = 5;

/** Erledigt höchstens eine Arbeit am Themenvorrat: Skript schreiben, Quellen nachlesen oder neue Themen suchen */
export async function runTopicWork({ admin, writer, source, today, check = checkFacts }: Deps) {
  const call = async (name: string, args?: Record<string, unknown>): Promise<unknown> => {
    const { data, error } = await admin.rpc(name, args);
    if (error) throw error;
    return data;
  };
  const claimed = await call('claim_series_topic_work');
  if (!claimed) return null;
  const work = workSchema.parse(claimed);

  if (work.kind === 'search') {
    try {
      const topics = await source.suggest({ known: work.known, count: PER_SEARCH });
      const added = topics.length ? await call('propose_topics', { p_series: work.seriesId, p_topics: topics }) : 0;
      return { kind: work.kind, added };
    } catch (err) {
      // Morgen gibt es den nächsten Versuch
      console.error('Themensuche fehlgeschlagen', err);
      return { kind: work.kind, error: message(err) };
    }
  }

  const id = work.topic!.id;
  try {
    const topic = topicSchema.parse(work.topic);
    if (work.kind === 'check') {
      const facts = await check(topic.facts, today);
      await call('save_topic_check', { p_topic: id, p_facts: facts });
      return { kind: work.kind, topic: id, found: facts.filter((f) => f.check === 'found').length, of: facts.length };
    }
    const bad = topic.facts.find((f) => f.check !== 'found' && f.check !== 'unreadable');
    if (bad) throw new Error(`Die Quelle zu „${bad.label.de}“ ist nicht geprüft`);
    const episode = await writer.write({ topic, number: work.number, lastDirection: work.lastDirection });
    const saved = await call('save_series_script', {
      p_topic: id,
      p_title: episode.title,
      p_script: episode.script,
      p_direction: episode.direction,
    });
    return { kind: work.kind, topic: id, episode: saved };
  } catch (err) {
    console.error('Arbeit am Thema fehlgeschlagen', err);
    await call('fail_topic_work', { p_topic: id, p_error: message(err) });
    return { kind: work.kind, topic: id, error: message(err) };
  }
}

function message(err: unknown): string {
  if (err instanceof z.ZodError) return 'Das Thema ist unvollständig';
  if (err instanceof Error) return err.message;
  return typeof err === 'object' && err && 'message' in err ? String(err.message) : 'Unbekannter Fehler';
}
