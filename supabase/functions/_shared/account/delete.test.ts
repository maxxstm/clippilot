import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';

import { deleteAccount, type DeleteDeps } from './delete.ts';

type Rows = Record<string, Record<string, unknown>[]>;

/** Nur so viel Supabase, wie das Löschen benutzt */
function fake(rows: Rows, files: string[] = []) {
  const log: string[] = [];
  let left = [...files];
  const admin = {
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        not: () => query,
        maybeSingle: () => Promise.resolve({ data: rows[table]?.[0] ?? null, error: null }),
        then: (done: (v: unknown) => unknown) => done({ data: rows[table] ?? [], error: null }),
      };
      return query;
    },
    storage: {
      from: (bucket: string) => ({
        list: (folder: string) => {
          const prefix = `${bucket}/${folder}/`;
          const names = new Map<string, string | null>();
          for (const file of left.filter((f) => f.startsWith(prefix))) {
            const [name = '', ...deeper] = file.slice(prefix.length).split('/');
            names.set(name, deeper.length ? null : name);
          }
          return Promise.resolve({ data: [...names].map(([name, id]) => ({ name, id })), error: null });
        },
        remove: (paths: string[]) => {
          left = left.filter((f) => !paths.includes(f.slice(bucket.length + 1)) || !f.startsWith(`${bucket}/`));
          return Promise.resolve({ error: null });
        },
      }),
    },
    rpc: () => Promise.resolve({ data: 'sk_test_x', error: null }),
    auth: {
      admin: {
        deleteUser: (id: string) => {
          log.push(`delete:${id}`);
          return Promise.resolve({ error: null });
        },
      },
    },
  } as unknown as SupabaseClient;
  return { admin, log, files: () => left };
}

const env = () => undefined;
const stripe = (status: string, fail = false) =>
  vi.fn<NonNullable<DeleteDeps['fetchImpl']>>((_url, init) =>
    Promise.resolve(new Response(JSON.stringify({ status }), { status: fail && init?.method ? 500 : 200 })),
  );

describe('deleteAccount', () => {
  it('entfernt Dateien samt Unterordnern und dann das Konto', async () => {
    const db = fake({ brands: [{ id: 'b1' }], social_accounts: [{ id: 's1' }] }, [
      'renders/u1/a.mp4',
      'renders/u1/server/b.mp4',
      'voice-takes/u1/c.wav',
      'reel-media/b1/d.webp',
      'reel-media/insights-s1/e.jpg',
      'renders/u2/fremd.mp4',
    ]);
    await deleteAccount('u1', { admin: db.admin, env });
    expect(db.files()).toEqual(['renders/u2/fremd.mp4']);
    expect(db.log).toEqual(['delete:u1']);
  });

  it('lässt das Betreiberkonto stehen', async () => {
    const db = fake({ app_admins: [{ user_id: 'u1' }] }, ['renders/u1/a.mp4']);
    await expect(deleteAccount('u1', { admin: db.admin, env })).rejects.toMatchObject({ code: 'admin_account' });
    expect(db.files()).toHaveLength(1);
    expect(db.log).toEqual([]);
  });

  it('beendet ein laufendes Abo bei Stripe', async () => {
    const db = fake({ contracts: [{ stripe_subscription_id: 'sub_1', status: 'paid' }] });
    const fetchImpl = stripe('active');
    await deleteAccount('u1', { admin: db.admin, env, fetchImpl });
    expect(fetchImpl.mock.calls.map(([url, init]) => `${init?.method} ${url}`)).toEqual([
      'GET https://api.stripe.com/v1/subscriptions/sub_1',
      'DELETE https://api.stripe.com/v1/subscriptions/sub_1',
    ]);
    expect(db.log).toEqual(['delete:u1']);
  });

  it('behält das Konto, wenn sich das Abo nicht beenden lässt', async () => {
    const db = fake({ contracts: [{ stripe_subscription_id: 'sub_1', status: 'paid' }] }, ['renders/u1/a.mp4']);
    await expect(
      deleteAccount('u1', { admin: db.admin, env, fetchImpl: stripe('active', true) }),
    ).rejects.toMatchObject({ code: 'subscription_active' });
    expect(db.files()).toHaveLength(1);
    expect(db.log).toEqual([]);
  });
});
