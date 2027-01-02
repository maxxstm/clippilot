import { beforeEach, describe, expect, it, vi } from 'vitest';

import { COINS, PRICES } from '../../../../apps/mobile/src/features/plans/model.ts';
import { fakeAdmin } from '../social/fakeAdmin.ts';
import { COIN_PRICES, offerFor, PLAN_PRICES, planFromLookupKey } from './catalog.ts';
import { handleBilling } from './handler.ts';
import { encodeParams, signPayload, verifySignature } from './stripe.ts';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const USER = uuid(1);
const SUB = uuid(50);
const PACK = uuid(51);
const RET = 'https://maxxstm.github.io/clippilot';
const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const contract = (values: object) => ({
  id: SUB,
  user_id: USER,
  kind: 'subscription',
  plan: 'creator',
  billing: 'monthly',
  coins: null,
  amount_cents: 1499,
  status: 'paid',
  paid_at: ago(1),
  stripe_session_id: 'cs_old',
  stripe_customer_id: 'cus_1',
  stripe_subscription_id: 'sub_1',
  stripe_payment_intent_id: null,
  livemode: false,
  ...values,
});
const pack = (values: object = {}) =>
  contract({
    id: PACK,
    kind: 'coins',
    plan: null,
    billing: null,
    coins: 150,
    amount_cents: 1299,
    stripe_subscription_id: null,
    stripe_payment_intent_id: 'pi_pack',
    ...values,
  });
const subscription = (values: object = {}) => ({
  id: 'sub_1',
  customer: 'cus_1',
  status: 'active',
  cancel_at: null,
  cancel_at_period_end: false,
  schedule: null,
  metadata: { contract_id: SUB },
  items: {
    data: [
      { current_period_end: 1_900_000_000, price: { lookup_key: 'clippilot_creator_monthly_1499', unit_amount: 1499 } },
    ],
  },
  ...values,
});

type Row = Record<string, unknown>;
type Call = { method: string; path: string; params: Record<string, string>; idempotency: string | null };
let tables: Record<string, Row[]>;
let secrets: Record<string, string | undefined>;
let rpcs: { name: string; args: Row }[];
let calls: Call[];
/** Antworten von Stripe je „METHODE pfad“; eine Zahl steht für einen Fehler mit diesem Status */
let stripe: Record<string, unknown>;
let coinsLeft: number;

const rpc = (name: string, answer: (args: Row) => unknown = () => null) => ({
  [name]: (args: Row) => {
    rpcs.push({ name, args });
    return answer(args);
  },
});
const names = () => rpcs.map((r) => r.name);
const callsTo = (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path);

function run(req: Request) {
  const admin = fakeAdmin(tables, {
    userId: USER,
    rpc: {
      get_app_secret: (a) => secrets[String(a.secret_name)] ?? null,
      ...rpc('set_app_secret', (a) => void (secrets[String(a.secret_name)] = String(a.secret_value))),
      ...rpc('apply_subscription'),
      ...rpc('apply_coin_purchase'),
      ...rpc('close_contract', () => coinsLeft),
    },
  });
  return handleBilling(req, {
    admin,
    env: (k) => (k === 'SUPABASE_URL' ? 'https://db.test' : undefined),
    fetchImpl: async (raw, init) => {
      const url = new URL(raw);
      const method = init?.method ?? 'GET';
      const path = url.pathname.replace('/v1/', '');
      const params = Object.fromEntries(method === 'GET' ? url.searchParams : new URLSearchParams(String(init?.body)));
      calls.push({ method, path, params, idempotency: new Headers(init?.headers).get('Idempotency-Key') });
      const known = stripe[`${method} ${path}`];
      const answer = typeof known === 'function' ? (known as (p: typeof params) => unknown)(params) : known;
      if (typeof answer === 'number')
        return Response.json({ error: { message: `Fehler ${answer} managed_payments` } }, { status: answer });
      if (answer !== undefined) return Response.json(answer);
      return Response.json(method === 'GET' ? { data: [] } : { id: `neu_${path}`, url: 'https://stripe.test/kasse' });
    },
  });
}
const send = (body: object, headers: Record<string, string> = { Authorization: 'Bearer nutzer' }) =>
  run(new Request('https://x.test', { method: 'POST', headers, body: JSON.stringify(body) }));
const event = async (type: string, object: object, secret = 'whsec_1') => {
  const payload = JSON.stringify({ type, data: { object } });
  const t = Math.floor(Date.now() / 1000);
  return run(
    new Request('https://x.test', {
      method: 'POST',
      headers: { 'stripe-signature': `t=${t},v1=${await signPayload(secret, t, payload)}` },
      body: payload,
    }),
  );
};
const buy = (item: object, more: object = {}) =>
  send({ action: 'checkout', item, consent: true, returnTo: RET, ...more });
const me = { name: 'Kim Beispiel', email: 'Kim@Example.com' };

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  tables = {
    billing_settings: [{ id: true, sales_open: true, live_allowed: false, managed_payments: true }],
    app_admins: [],
    contracts: [],
    contract_notices: [],
  };
  secrets = { stripe_secret_key: 'sk_test_1', stripe_webhook_secret: 'whsec_1' };
  rpcs = [];
  calls = [];
  coinsLeft = 150;
  stripe = { 'GET products/clippilot_creator': 404, 'GET products/clippilot_coins_50': 404 };
});

describe('Preise', () => {
  it('sind in App und Server gleich', () => {
    expect(PLAN_PRICES).toEqual(PRICES);
    expect(Object.entries(COIN_PRICES).map(([coins, cents]) => ({ coins: Number(coins), cents }))).toEqual(COINS);
  });
  it('lassen sich aus dem Schlüssel wieder lesen, fremde nicht', () => {
    expect(planFromLookupKey(offerFor({ plan: 'autopilot', billing: 'yearly' }).lookupKey)).toEqual({
      plan: 'autopilot',
      billing: 'yearly',
    });
    expect(planFromLookupKey('beratung_monatlich')).toBeNull();
    expect(planFromLookupKey(null)).toBeNull();
  });
});

describe('Stripe-Grundlagen', () => {
  it('schreibt verschachtelte Felder wie von Stripe verlangt', () => {
    expect(decodeURIComponent(encodeParams({ a: [{ b: 1 }], c: { d: true }, e: undefined }).toString())).toBe(
      'a[0][b]=1&c[d]=true',
    );
  });
  it('nimmt nur frische, richtig unterschriebene Meldungen an', async () => {
    const t = 1_800_000_000;
    const header = `t=${t},v1=${await signPayload('geheim', t, 'x')}`;
    expect(await verifySignature('x', header, 'geheim', t * 1000)).toBe(true);
    expect(await verifySignature('y', header, 'geheim', t * 1000)).toBe(false);
    expect(await verifySignature('x', header, 'anderes', t * 1000)).toBe(false);
    expect(await verifySignature('x', header, 'geheim', (t + 301) * 1000)).toBe(false);
    expect(await verifySignature('x', 'unsinn', 'geheim', t * 1000)).toBe(false);
  });
});

describe('Kaufen', () => {
  it('legt Vertrag, Produkt und Preis an und schickt zur Kasse von Stripe', async () => {
    const res = await buy({ plan: 'creator', billing: 'yearly' });
    expect(await res.json()).toEqual({ url: 'https://stripe.test/kasse' });
    const row = tables.contracts![0]!;
    expect(row).toMatchObject({ plan: 'creator', billing: 'yearly', amount_cents: 11999, status: 'pending' });
    expect(callsTo('POST', 'prices')[0]!.params).toMatchObject({
      unit_amount: '11999',
      currency: 'eur',
      tax_behavior: 'inclusive',
      'recurring[interval]': 'year',
    });
    const session = callsTo('POST', 'checkout/sessions')[0]!.params;
    expect(session).toMatchObject({
      mode: 'subscription',
      'managed_payments[enabled]': 'true',
      'subscription_data[metadata][contract_id]': row.id,
      success_url: `${RET}/subscription?done=${row.id}`,
      'branding_settings[display_name]': 'ClipPilot',
      'branding_settings[icon][url]': `${RET}/icons/icon-512.png`,
    });
    // Zahlarten wählt Stripe passend zum Gerät, eine feste Liste würde Apple Pay und Co. ausschließen
    expect(Object.keys(session).some((k) => k.startsWith('payment_method_types'))).toBe(false);
  });
  it('gibt beim ersten Abo den Testzeitraum: Creator gratis, Autopilot gegen Gebühr', async () => {
    await buy({ plan: 'creator', billing: 'yearly' });
    const free = callsTo('POST', 'checkout/sessions')[0]!.params;
    expect(free['subscription_data[trial_period_days]']).toBe('14');
    expect(free['line_items[1][price]']).toBeUndefined();
    tables.contracts = [];
    await buy({ plan: 'autopilot', billing: 'monthly' });
    const paid = callsTo('POST', 'checkout/sessions')[1]!.params;
    expect(paid['subscription_data[trial_period_days]']).toBe('30');
    expect(paid['line_items[1][quantity]']).toBe('1');
    expect(callsTo('POST', 'prices').map((c) => c.params.unit_amount)).toContain('999');
  });
  it('gibt den Testzeitraum kein zweites Mal', async () => {
    tables.contracts = [contract({ status: 'ended' })];
    await buy({ plan: 'autopilot', billing: 'monthly' });
    const session = callsTo('POST', 'checkout/sessions')[0]!.params;
    expect(session['subscription_data[trial_period_days]']).toBeUndefined();
    expect(session['line_items[1][price]']).toBeUndefined();
  });
  it('sagt ohne Anmeldung nur, ob ein Abo nötig ist', async () => {
    const ask = async () =>
      (
        await run(new Request('https://db.test/functions/v1/billing', { method: 'POST', body: '{"action":"status"}' }))
      ).json();
    tables.billing_settings![0]!.limits_enforced = false;
    expect(await ask()).toEqual({ required: false });
    Object.assign(tables.billing_settings![0]!, { sales_open: true, limits_enforced: true });
    expect(await ask()).toEqual({ required: true });
  });
  it('braucht beim Abo keine Zustimmung, weil der Widerruf alles erstattet', async () => {
    expect((await buy({ plan: 'creator', billing: 'yearly' }, { consent: undefined })).status).toBe(200);
  });
  it('nimmt keinen Preis und keine fremde Rücksprungadresse vom Client an', async () => {
    expect((await buy({ coins: 51 })).status).toBe(400);
    expect((await buy({ coins: 50 }, { consent: false })).status).toBe(400);
    expect((await buy({ coins: 50 }, { consent: undefined })).status).toBe(400);
    expect((await buy({ plan: 'creator', billing: 'yearly' }, { returnTo: 'https://evil.test' })).status).toBe(400);
    expect(callsTo('POST', 'checkout/sessions')).toHaveLength(0);
  });
  it('vor dem Verkaufsstart nur für Admins', async () => {
    tables.billing_settings![0]!.sales_open = false;
    expect((await buy({ plan: 'creator', billing: 'yearly' })).status).toBe(403);
    tables.app_admins = [{ user_id: USER }];
    expect((await buy({ plan: 'creator', billing: 'yearly' })).status).toBe(200);
  });
  it('sperrt echte Schlüssel, bis sie freigegeben sind', async () => {
    secrets.stripe_secret_key = 'sk_live_1';
    expect(await (await buy({ plan: 'creator', billing: 'yearly' })).json()).toEqual({ error: 'live_blocked' });
    expect(calls).toHaveLength(0);
  });
  it('kein zweites Abo, Münzen nur mit Abo', async () => {
    expect(await (await buy({ coins: 50 })).json()).toEqual({ error: 'plan_required' });
    tables.contracts = [contract({})];
    expect(await (await buy({ plan: 'autopilot', billing: 'monthly' })).json()).toEqual({
      error: 'already_subscribed',
    });
    expect((await buy({ coins: 50 })).status).toBe(200);
    expect(callsTo('POST', 'checkout/sessions')[0]!.params).toMatchObject({ mode: 'payment', customer: 'cus_1' });
  });
  it('schließt eine noch offene Kasse, bevor eine neue aufgeht', async () => {
    tables.contracts = [contract({ status: 'pending', paid_at: null, stripe_subscription_id: null })];
    stripe['GET checkout/sessions/cs_old'] = { id: 'cs_old', status: 'open' };
    expect((await buy({ plan: 'creator', billing: 'monthly' })).status).toBe(200);
    expect(callsTo('POST', 'checkout/sessions/cs_old/expire')).toHaveLength(1);
  });
  it('übernimmt eine schon bezahlte Kasse, statt noch einmal zu verkaufen', async () => {
    tables.contracts = [contract({ status: 'pending', paid_at: null })];
    stripe['GET checkout/sessions/cs_old'] = {
      id: 'cs_old',
      status: 'complete',
      mode: 'subscription',
      subscription: 'sub_1',
      metadata: { contract_id: SUB },
    };
    stripe['GET subscriptions/sub_1'] = subscription();
    expect((await buy({ plan: 'creator', billing: 'monthly' })).status).toBe(409);
    expect(names()).toContain('apply_subscription');
  });
  it('richtet die Meldungen von Stripe beim ersten Kauf selbst ein', async () => {
    secrets.stripe_webhook_secret = undefined;
    stripe['GET webhook_endpoints'] = {
      data: [
        { id: 'we_alt', url: 'https://db.test/functions/v1/billing' },
        { id: 'we_fremd', url: 'https://andere.test' },
      ],
    };
    stripe['POST webhook_endpoints'] = { secret: 'whsec_neu' };
    await buy({ plan: 'creator', billing: 'monthly' });
    expect(secrets.stripe_webhook_secret).toBe('whsec_neu');
    expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.path)).toEqual(['webhook_endpoints/we_alt']);
  });
  it('testet ohne Managed Payments weiter, verkauft aber nie echt ohne', async () => {
    stripe['POST checkout/sessions'] = (p: Record<string, string>) =>
      p['managed_payments[enabled]'] ? 400 : { id: 'cs_1', url: 'https://stripe.test/normal' };
    expect(await (await buy({ plan: 'creator', billing: 'monthly' })).json()).toEqual({
      url: 'https://stripe.test/normal',
    });
    secrets.stripe_secret_key = 'sk_live_1';
    tables.billing_settings![0]!.live_allowed = true;
    tables.contracts = [];
    expect((await buy({ plan: 'creator', billing: 'monthly' })).status).toBe(502);
  });
});

describe('Meldungen von Stripe', () => {
  it('ohne gültige Unterschrift passiert nichts', async () => {
    expect((await event('customer.subscription.updated', { id: 'sub_1' }, 'falsch')).status).toBe(400);
    expect(calls).toHaveLength(0);
  });
  it('übernimmt den frisch geladenen Stand, nicht den aus der Meldung', async () => {
    stripe['GET subscriptions/sub_1'] = subscription({ status: 'canceled' });
    expect((await event('customer.subscription.updated', subscription())).status).toBe(200);
    expect(rpcs.at(-1)).toMatchObject({ name: 'apply_subscription', args: { p_active: false, p_contract: SUB } });
  });
  it('meldet einen Zeitraum erst als bezahlt, wenn die Rechnung bezahlt ist', async () => {
    const paidUp = async (values: object) => {
      stripe['GET subscriptions/sub_1'] = subscription(values);
      await event('customer.subscription.updated', { id: 'sub_1' });
      return rpcs.at(-1)!.args.p_paid_up;
    };
    expect(await paidUp({ latest_invoice: { status: 'paid' } })).toBe(true);
    expect(await paidUp({ latest_invoice: { status: 'open' } })).toBe(false);
    expect(await paidUp({ status: 'trialing', latest_invoice: { status: 'paid' } })).toBe(false);
    expect(await paidUp({ latest_invoice: 'in_1' })).toBeNull();
    expect(callsTo('GET', 'subscriptions/sub_1')[0]!.params).toEqual({ 'expand[0]': 'latest_invoice' });
  });
  it('übernimmt das Abo, sobald seine Rechnung bezahlt ist', async () => {
    stripe['GET invoices/in_1'] = { parent: { subscription_details: { subscription: 'sub_1' } } };
    stripe['GET subscriptions/sub_1'] = subscription({ latest_invoice: { status: 'paid' } });
    await event('invoice.paid', { id: 'in_1' });
    expect(rpcs.at(-1)).toMatchObject({ name: 'apply_subscription', args: { p_paid_up: true } });
  });
  it('ergänzt neue Ereignisse an einem schon eingerichteten Webhook', async () => {
    stripe['GET webhook_endpoints'] = {
      data: [{ id: 'we_1', url: 'https://db.test/functions/v1/billing', enabled_events: ['charge.refunded'] }],
    };
    await buy({ plan: 'creator', billing: 'monthly' });
    expect(Object.values(callsTo('POST', 'webhook_endpoints/we_1')[0]!.params)).toContain('invoice.paid');
  });
  it('schreibt Münzen erst gut, wenn bezahlt ist', async () => {
    const session = { id: 'cs_1', mode: 'payment', metadata: { contract_id: PACK }, payment_intent: 'pi_1' };
    stripe['GET checkout/sessions/cs_1'] = { ...session, payment_status: 'unpaid' };
    await event('checkout.session.completed', { id: 'cs_1' });
    expect(names()).toEqual([]);
    stripe['GET checkout/sessions/cs_1'] = { ...session, payment_status: 'paid' };
    await event('checkout.session.async_payment_succeeded', { id: 'cs_1' });
    expect(names()).toEqual(['apply_coin_purchase']);
  });
  it('lässt Abos aus anderen Geschäften im selben Konto in Ruhe', async () => {
    stripe['GET subscriptions/sub_9'] = subscription({ id: 'sub_9', metadata: {} });
    expect((await event('customer.subscription.created', { id: 'sub_9' })).status).toBe(200);
    expect(names()).toEqual([]);
  });
  it('nimmt Münzen zurück, wenn Stripe erstattet', async () => {
    tables.contracts = [pack()];
    await event('charge.refunded', { id: 'ch_1', refunded: true, payment_intent: 'pi_pack' });
    expect(rpcs.at(-1)).toMatchObject({ name: 'close_contract', args: { p_contract: PACK, p_status: 'refunded' } });
  });
});

describe('Kündigen', () => {
  it('zum Ende des Zeitraums, mit Vermerk; ein vorgemerkter Wechsel entfällt', async () => {
    tables.contracts = [contract({})];
    stripe['GET subscriptions/sub_1'] = subscription({ schedule: 'sub_sched_1' });
    stripe['POST subscriptions/sub_1'] = subscription({ cancel_at_period_end: true });
    const res = await send({ action: 'cancel', contractId: SUB, ...me });
    expect(await res.json()).toMatchObject({ endsAt: new Date(1_900_000_000_000).toISOString() });
    expect(callsTo('POST', 'subscription_schedules/sub_sched_1/release')).toHaveLength(1);
    expect(tables.contract_notices![0]).toMatchObject({ kind: 'cancel', contract_id: SUB, email: 'kim@example.com' });
    expect(tables.contract_notices![0]!.handled_at).toBeTruthy();
  });
  it('hält den Eingang auch fest, wenn Stripe ausfällt', async () => {
    tables.contracts = [contract({})];
    stripe['GET subscriptions/sub_1'] = 500;
    expect((await send({ action: 'cancel', contractId: SUB, ...me })).status).toBe(502);
    expect(tables.contract_notices).toHaveLength(1);
    expect(tables.contract_notices![0]!.handled_at).toBeUndefined();
  });
  it('fremde Verträge sind tabu', async () => {
    tables.contracts = [contract({ user_id: uuid(2) })];
    expect((await send({ action: 'cancel', contractId: SUB, ...me })).status).toBe(404);
    expect((await send({ action: 'withdraw', contractId: SUB, ...me })).status).toBe(404);
  });
  it('geht auch ohne Anmeldung, aber nicht beliebig oft', async () => {
    const notice = () => send({ action: 'notice', kind: 'cancel', contractRef: 'weiß nicht', ...me }, {});
    expect(await (await notice()).json()).toMatchObject({ manual: true });
    for (let i = 0; i < 4; i++) await notice();
    expect((await notice()).status).toBe(429);
    expect((await send({ action: 'cancel', contractId: SUB, ...me }, {})).status).toBe(401);
  });
});

describe('Widerrufen', () => {
  it('beendet das Abo sofort und zahlt alles zurück', async () => {
    tables.contracts = [contract({})];
    stripe['GET subscriptions/sub_1'] = subscription();
    stripe['GET invoices'] = { data: [{ id: 'in_1' }, { id: 'in_2' }] };
    stripe['GET invoice_payments'] = (p: Record<string, string>) => ({
      data: [{ status: 'paid', payment: { payment_intent: `pi_${p.invoice}` } }],
    });
    stripe['POST refunds'] = { amount: 1499 };
    const res = await send({ action: 'withdraw', contractId: SUB, ...me });
    expect(await res.json()).toMatchObject({ refundCents: 2998 });
    expect(callsTo('DELETE', 'subscriptions/sub_1')).toHaveLength(1);
    expect(callsTo('POST', 'refunds').map((c) => c.idempotency)).toEqual([
      `withdraw-${SUB}-pi_in_1`,
      `withdraw-${SUB}-pi_in_2`,
    ]);
    // Zweimal geht nicht
    expect((await send({ action: 'withdraw', contractId: SUB, ...me })).status).toBe(409);
  });
  it('erstattet bei Münzen den unbenutzten Teil', async () => {
    tables.contracts = [pack()];
    coinsLeft = 100;
    stripe['POST refunds'] = { amount: 866 };
    expect(await (await send({ action: 'withdraw', contractId: PACK, ...me })).json()).toMatchObject({
      refundCents: 866,
    });
    expect(callsTo('POST', 'refunds')[0]!.params).toMatchObject({ payment_intent: 'pi_pack', amount: '866' });
  });
  it('lässt sich nach einem Ausfall wiederholen', async () => {
    tables.contracts = [pack()];
    stripe['POST refunds'] = 500;
    expect((await send({ action: 'withdraw', contractId: PACK, ...me })).status).toBe(502);
    tables.contracts[0]!.status = 'withdrawn';
    stripe['POST refunds'] = { amount: 1299 };
    expect((await send({ action: 'withdraw', contractId: PACK, ...me })).status).toBe(200);
  });
  it('nur in den ersten 14 Tagen', async () => {
    tables.contracts = [contract({ paid_at: ago(16) })];
    expect(await (await send({ action: 'withdraw', contractId: SUB, ...me })).json()).toEqual({ error: 'too_late' });
  });
});

describe('Kundenportal', () => {
  it('öffnet den Wechsel mit eigener Einstellung', async () => {
    tables.contracts = [contract({})];
    expect((await send({ action: 'portal', change: true, returnTo: RET })).status).toBe(200);
    expect(callsTo('POST', 'billing_portal/configurations')).toHaveLength(1);
    expect(callsTo('POST', 'billing_portal/sessions')[0]!.params).toMatchObject({
      customer: 'cus_1',
      'flow_data[subscription_update][subscription]': 'sub_1',
    });
    expect((await send({ action: 'portal', returnTo: RET }, {})).status).toBe(401);
  });
});
