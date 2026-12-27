import type { SupabaseClient } from '@supabase/supabase-js';

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string } | null };

let nextId = 0;

/** Kleine Datenbank im Speicher für Tests: kann genau die Abfragen, die publishHandler stellt. */
export function fakeAdmin(tables: Record<string, Row[]>, o: { userId: string; rpc: Record<string, () => unknown> }) {
  const from = (table: string) => {
    const rows = (tables[table] ??= []);
    const filters: ((r: Row) => boolean)[] = [];
    let max = Infinity;
    let change: { insert?: Row; update?: Row; remove?: boolean } = {};
    const run = (): Row[] => {
      if (change.insert) {
        const row = {
          id: `00000000-0000-4000-9000-${String(++nextId).padStart(12, '0')}`,
          updated_at: new Date().toISOString(),
          container_id: null,
          ...change.insert,
        };
        rows.push(row);
        return [row];
      }
      const hits = rows.filter((r) => filters.every((f) => f(r))).slice(0, max);
      if (change.update)
        for (const r of hits) Object.assign(r, change.update, { updated_at: new Date().toISOString() });
      if (change.remove) for (const r of hits) rows.splice(rows.indexOf(r), 1);
      return hits.map((r) => ({ ...r }));
    };
    const one = async (strict: boolean): Promise<Result> => {
      const hits = run();
      if (hits.length > 1 || (strict && !hits.length))
        return { data: null, error: { message: `${hits.length} Zeilen statt einer` } };
      return { data: hits[0] ?? null, error: null };
    };
    const filter = (f: (r: Row) => boolean) => {
      filters.push(f);
      return q;
    };
    const q = {
      select: () => q,
      order: () => q,
      limit: (n: number) => ((max = n), q),
      eq: (k: string, v: unknown) => filter((r) => r[k] === v),
      gt: (k: string, v: string) => filter((r) => String(r[k]) > v),
      not: (k: string) => filter((r) => r[k] != null),
      insert: (row: Row) => ((change = { insert: row }), q),
      update: (row: Row) => ((change = { update: row }), q),
      delete: () => ((change = { remove: true }), q),
      single: () => one(true),
      maybeSingle: () => one(false),
      then: (done: (r: Result) => unknown) => Promise.resolve({ data: run(), error: null }).then(done),
    };
    return q;
  };
  return {
    from,
    rpc: async (name: string) => ({ data: o.rpc[name]?.() ?? null, error: null }),
    auth: { getUser: async () => ({ data: { user: { id: o.userId } }, error: null }) },
    storage: {
      from: () => ({
        createSignedUrl: async (path: string) => ({ data: { signedUrl: `https://files.test/${path}` }, error: null }),
      }),
    },
  } as unknown as SupabaseClient;
}
